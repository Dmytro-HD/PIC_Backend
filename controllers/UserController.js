const asyncHandler = require('express-async-handler');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs'); 
const { User, ROLES } = require('../models/User'); 
const { canViewNetwork } = require('../utils/networkAccess');

const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

const loginUser = asyncHandler(async (req, res) => {
    const { username, password } = req.body;

    const user = await User.findOne({ username });

    if (!user) {
        res.status(401);
        throw new Error('Невірне ім\'я користувача або пароль');
    }

    let isPasswordCorrect = false;
    
    if (user.passwordHash.startsWith('$2a$') || user.passwordHash.startsWith('$2b$')) {
        isPasswordCorrect = await bcrypt.compare(password, user.passwordHash);
    } 
    else if (user.passwordHash === password) {
        isPasswordCorrect = true;
        
        const salt = await bcrypt.genSalt(10);
        user.passwordHash = await bcrypt.hash(password, salt);
        await user.save();
        req.log.info('auth.password_hash.migrated');
    }

    if (isPasswordCorrect) {
        req.log.info({ role: user.role }, 'auth.login.succeeded');
        res.json({
            _id: user.id,
            name: user.name,
            username: user.username,
            role: user.role,
            company: user.company,
            networks: user.networks,
            canViewAllNetworks: user.canViewAllNetworks === true,
            visitSchedule: user.visitSchedule || [],
            token: generateToken(user._id)
        });
    } else {
        res.status(401);
        throw new Error('Невірне ім\'я користувача або пароль');
    }
});

const guestLogin = asyncHandler(async (req, res) => {
    const guestId = 'guest_' + Date.now();
    req.log.info('auth.guest_login.succeeded');
    const token = jwt.sign(
        { id: guestId, role: 'guest' }, 
        process.env.JWT_SECRET, 
        { expiresIn: '30d' }
    );

    res.json({
        _id: guestId,
        name: 'Гість',
        username: 'guest',
        role: 'guest',
        company: null,
        networks: [],
        canViewAllNetworks: false,
        visitSchedule: [],
        token: token
    });
});

const getAllUsers = asyncHandler(async (req, res) => {
    const users = await User.find().sort({ createdAt: -1 }).select('-passwordHash');
    res.json(users);
});

const getCurrentUser = asyncHandler(async (req, res) => {
    res.json({
        _id: req.user._id,
        name: req.user.name,
        role: req.user.role,
        company: req.user.company || null,
        networks: req.user.networks || [],
        canViewAllNetworks: req.user.canViewAllNetworks === true,
        visitSchedule: req.user.visitSchedule || [],
    });
});

const createUser = asyncHandler(async (req, res) => {
    const { password, ...otherData } = req.body;
    if (Object.hasOwn(otherData, 'canViewAllNetworks') && typeof otherData.canViewAllNetworks !== 'boolean') {
        res.status(400);
        throw new Error('Дозвіл на всі магазини має бути логічним значенням');
    }

    const rawPassword = password || '12345678';

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(rawPassword, salt); 

    const newUser = new User({
        ...otherData,
        passwordHash: hashedPassword 
    });

    const savedUser = await newUser.save();
    
    const userResponse = savedUser.toObject();
    delete userResponse.passwordHash;

    res.status(201).json(userResponse);
});

const updateUser = asyncHandler(async (req, res) => {
    const allowedFields = ['name', 'username', 'role', 'company', 'networks', 'canViewAllNetworks', 'visitSchedule'];
    const updateData = Object.fromEntries(allowedFields.filter(key => Object.hasOwn(req.body, key)).map(key => [key, req.body[key]]));
    const filter = { _id: req.params.id };
    if (Object.hasOwn(updateData, 'canViewAllNetworks')) {
        if (req.user.role !== ROLES.ADMIN) {
            res.status(403);
            throw new Error('Лише адміністратор може змінювати доступ до всіх магазинів');
        }
        if (typeof updateData.canViewAllNetworks !== 'boolean') {
            res.status(400);
            throw new Error('Дозвіл на всі магазини має бути логічним значенням');
        }
    }
    if (req.user.role !== ROLES.ADMIN) {
        const target = await User.findById(req.params.id).select('role company networks');
        if (!target || target.role !== ROLES.USER || !req.user.company ||
            target.company?.trim().toLowerCase() !== req.user.company.trim().toLowerCase() ||
            (updateData.role !== undefined && updateData.role !== ROLES.USER) ||
            (updateData.company !== undefined && updateData.company !== target.company)) {
            res.status(403);
            throw new Error('Немає доступу до зміни цього користувача');
        }
        filter.role = ROLES.USER;
        filter.company = target.company;
        if (updateData.networks !== undefined) {
            if (!Array.isArray(updateData.networks)) {
                res.status(400);
                throw new Error('Некоректний список магазинів');
            }
            const before = new Set((target.networks || []).map(String));
            const after = new Set(updateData.networks.map(String));
            const changes = [...before].filter(id => !after.has(id)).concat([...after].filter(id => !before.has(id)));
            if (changes.some(id => !canViewNetwork(req.user, id))) {
                res.status(403);
                throw new Error('Немає доступу до зміни цих магазинів');
            }
        }
    }

    if (req.body.password) {
        const salt = await bcrypt.genSalt(10);
        updateData.passwordHash = await bcrypt.hash(req.body.password, salt);
    }

    const updatedUser = await User.findOneAndUpdate(
        filter,
        { $set: updateData },
        { returnDocument: 'after', runValidators: true } 
    ).select('-passwordHash');

    if (!updatedUser) {
        res.status(404);
        throw new Error('User not found');
    }

    res.json(updatedUser);
});

const deleteUser = asyncHandler(async (req, res) => {
    const deletedUser = await User.findByIdAndDelete(req.params.id);
    
    if (!deletedUser) {
        res.status(404);
        throw new Error('User not found');
    }

    res.json({ message: 'User has successfully deleted' });
});

module.exports = { 
    getAllUsers, 
    createUser, 
    updateUser, 
    deleteUser,
    loginUser,
    guestLogin,
    getCurrentUser
};
