const express = require('express');

const { 
    getAllNetworks, 
    createNetwork, 
    updateNetwork, 
    deleteNetwork 
} = require('../controllers/NetworkContoller');
const { getProductsByNetwork } = require('../controllers/NetworkProductContoller');

const { protect, authorize } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();

router.get('/', getAllNetworks);
router.get('/:id/products', getProductsByNetwork);

router.post('/', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createNetwork);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateNetwork);
router.delete('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), deleteNetwork);

module.exports = router;