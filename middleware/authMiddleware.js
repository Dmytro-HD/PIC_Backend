const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const { User } = require('../models/User');

const protect = asyncHandler(async (req, res, next) => {
    let token;

    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
        try {
            token = req.headers.authorization.split(' ')[1];

            const decoded = jwt.verify(token, process.env.JWT_SECRET);

            if (decoded.role === 'guest') {
                req.user = { 
                    _id: decoded.id, 
                    role: 'guest',
                    name: 'Гість'
                };
                return next(); // Обов'язково return, щоб код не пішов виконувати User.findById
            }

            req.user = await User.findById(decoded.id).select('-passwordHash');

            if (!req.user) {
                res.status(401);
                throw new Error('Не авторизовано, користувача не знайдено в системі');
            }
            
            next(); 
        } catch (error) {
            res.status(401);
            throw new Error('Не авторизовано, токен недійсний');
        }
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
            throw new Error(`Користувачам з роллю ${req.user.role} заборонено доступ до цієї дії`);
        }
        next();
    };
};

module.exports = { protect, authorize };