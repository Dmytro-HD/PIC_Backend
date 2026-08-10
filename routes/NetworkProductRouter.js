const express = require('express');

const { 
    getAllNetworkProducts, 
    createNetworkProduct, 
    updateNetworkProduct, 
    deleteNetworkProduct,
    getProductsByNetwork,
    copyNetworkProducts,
    getNetworksByProduct,
    updateProductNetworks
} = require('../controllers/NetworkProductContoller');

const { protect, authorize } = require('../middleware/authMiddleware');
const { ROLES } = require('../models/User');

const router = express.Router();

router.get('/', getAllNetworkProducts);
router.get('/:networkId/products', getProductsByNetwork);
router.get('/product/:productId', getNetworksByProduct);
router.put('/product/:productId', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateProductNetworks);

router.post('/copy', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), copyNetworkProducts);
router.post('/', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), createNetworkProduct);
router.put('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), updateNetworkProduct);
router.delete('/:id', protect, authorize(ROLES.ADMIN, ROLES.COMPANY), deleteNetworkProduct);


module.exports = router;