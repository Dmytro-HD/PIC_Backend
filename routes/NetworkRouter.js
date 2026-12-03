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
const { getMatrices, createMatrix, activateMatrix } = require('../controllers/AssortmentMatrixController');

router.get('/:networkId/matrices', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), getMatrices);
router.post('/:networkId/matrices', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createMatrix);
router.post('/:networkId/matrices/activate', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), activateMatrix);

router.get('/', protect, getAllNetworks);
router.get('/:id/products', protect, getProductsByNetwork);

router.post('/', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createNetwork);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateNetwork);
router.delete('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), deleteNetwork);

module.exports = router;
