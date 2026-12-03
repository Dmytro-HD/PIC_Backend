const asyncHandler = require('express-async-handler');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs'); 
const { User, ROLES } = require('../models/User'); 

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
    });
});

const createUser = asyncHandler(async (req, res) => {
    const { password, ...otherData } = req.body;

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
    let updateData = { ...req.body };

    if (updateData.password) {
        const salt = await bcrypt.genSalt(10);
        updateData.passwordHash = await bcrypt.hash(updateData.password, salt);
        delete updateData.password; 
    }

    const updatedUser = await User.findByIdAndUpdate(
        req.params.id,
        updateData,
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
