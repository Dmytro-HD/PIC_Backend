const express = require('express');

const { getAllProducts, createProduct, updateProduct, deleteProduct } = require('../controllers/ProductContoller');

const { protect, authorize } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();

// router.get('/', protect, authorize(ROLES.USER, ROLES.COMPANY, ROLES.ADMIN, ROLES.GUEST), getAllProducts);
router.get('/', getAllProducts);

router.post('/', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createProduct);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateProduct);
router.delete('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), deleteProduct);

module.exports = router;