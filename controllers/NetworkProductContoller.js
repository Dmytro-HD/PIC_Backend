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

const copyNetworkProducts = asyncHandler(async (req, res) => {
    const { sourceNetworkId, targetNetworkId, mode = 'append' } = req.body;

    if (!sourceNetworkId || !targetNetworkId) {
        res.status(400);
        throw new Error('Виберіть джерело та цільову точку продажу');
    }

    if (String(sourceNetworkId) === String(targetNetworkId)) {
        res.status(400);
        throw new Error('Джерело та ціль не можуть бути однаковими');
    }

    const sourceLinks = await NetworkProduct.find({ networkId: sourceNetworkId });
    if (sourceLinks.length === 0) {
        return res.json({ count: 0, message: 'У джерелі немає прив\'язаних товарів' });
    }

    if (mode === 'replace') {
        await NetworkProduct.deleteMany({ networkId: targetNetworkId });
    }

    const existingTargetLinks = await NetworkProduct.find({ networkId: targetNetworkId });
    const existingProductIds = new Set(existingTargetLinks.map(l => String(l.productId)));

    const newLinksToInsert = [];
    for (const link of sourceLinks) {
        const pIdStr = String(link.productId);
        if (!existingProductIds.has(pIdStr)) {
            newLinksToInsert.push({
                networkId: targetNetworkId,
                productId: link.productId
            });
            existingProductIds.add(pIdStr);
        }
    }

    if (newLinksToInsert.length > 0) {
        await NetworkProduct.insertMany(newLinksToInsert);
    }

    res.json({
        count: newLinksToInsert.length,
        message: `Успішно скопійовано ${newLinksToInsert.length} товарів`
    });
});

module.exports = { 
    getAllNetworkProducts, 
    createNetworkProduct, 
    updateNetworkProduct, 
    deleteNetworkProduct,
    getProductsByNetwork,
    copyNetworkProducts
};