const asyncHandler = require('express-async-handler');
const NetworkProduct = require('../models/NetworkProduct'); 

const getAllNetworkProducts = asyncHandler(async (req, res) => {
    const networkProducts = await NetworkProduct.find().sort({ createdAt: -1 });
    res.json(networkProducts);
});

const createNetworkProduct = asyncHandler(async (req, res) => {
    const newNetworkProduct = new NetworkProduct(req.body);
    const savedNetworkProduct = await newNetworkProduct.save();
    res.status(201).json(savedNetworkProduct);
});

const updateNetworkProduct = asyncHandler(async (req, res) => {
    const updatedNetworkProduct = await NetworkProduct.findByIdAndUpdate(
        req.params.id,
        req.body,
        { returnDocument: 'after', runValidators: true } 
    );

    if (!updatedNetworkProduct) {
        res.status(404);
        throw new Error('NetworkProduct not found');
    }

    res.json(updatedNetworkProduct);
});

const getProductsByNetwork = asyncHandler(async (req, res) => {
    const networkProducts = await NetworkProduct.find({ networkId: req.params.networkId })
        .populate('productId'); 
      
    const formattedData = networkProducts.map(np => {
        if (!np.productId) return null; 
        if (req.query.includeInactive !== 'true' && req.query.all !== 'true' && np.productId.isActive === false) return null;

        return {
            linkId: np._id, 
            ...np.productId._doc 
        };
    }).filter(item => item !== null); 

    res.json(formattedData);
});

const deleteNetworkProduct = asyncHandler(async (req, res) => {
    const deletedNetworkProduct = await NetworkProduct.findByIdAndDelete(req.params.id);
    
    if (!deletedNetworkProduct) {
        res.status(404);
        throw new Error('NetworkProduct not found');
    }

    res.json({ message: 'Товар успішно відкріплено від точки' });
});

module.exports = { 
    getAllNetworkProducts, 
    createNetworkProduct, 
    updateNetworkProduct, 
    deleteNetworkProduct,
    getProductsByNetwork
};