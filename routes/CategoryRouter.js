const express = require('express');

const { 
    getAllCategories, 
    createCategory, 
    updateCategory, 
    deleteCategory 
} = require('../controllers/CategoryContoller');

const { protect, authorize } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();

router.get('/', protect, authorize(ROLES.USER, ROLES.COMPANY, ROLES.ADMIN, ROLES.GUEST), getAllCategories);

router.post('/', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createCategory);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateCategory);
router.delete('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), deleteCategory);

module.exports = router;