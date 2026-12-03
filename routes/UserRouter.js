const express = require('express');

const { 
    getAllUsers, 
    createUser, 
    updateUser, 
    deleteUser,
    loginUser,
    guestLogin,
    getCurrentUser
} = require('../controllers/UserController');

const { protect, authorize } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();

router.get('/', getAllUsers);
router.post('/login', loginUser);
router.get('/guest', guestLogin);
router.get('/me', protect, getCurrentUser);

router.post('/', protect, authorize(ROLES.ADMIN), createUser);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateUser);
router.delete('/:id', protect, authorize(ROLES.ADMIN), deleteUser);

module.exports = router;
