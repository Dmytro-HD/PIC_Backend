const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const { User } = require('../models/User');

const protect = asyncHandler(async (req, res, next) => {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        let decoded;
        try {
            token = req.headers.authorization.split(' ')[1];
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            res.status(401);
            throw new Error('Не авторизовано, токен недійсний');
        }
        if (decoded.role === 'guest') {
            req.user = { _id: decoded.id, role: 'guest', name: 'Гість' };
            return next();
        }

        req.user = await User.findById(decoded.id).select('-passwordHash');

        if (!req.user) {
            res.status(401);
            throw new Error('Не авторизовано, користувача не знайдено в системі');
        }
        return next();
    }

    if (!token) {
        res.status(401);
        throw new Error('Не авторизовано, немає токена');
    }
});

const authorize = (...roles) => {
    return (req, res, next) => {
        if (!req.user || !roles.includes(req.user.role)) {
            res.status(403); 
            throw new Error(`Користувачам з роллю ${req.user?.role || 'unknown'} заборонено доступ до цієї дії`);
        }
        next();
    };
};

module.exports = { protect, authorize };
