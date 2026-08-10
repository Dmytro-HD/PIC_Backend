const asyncHandler = require('express-async-handler');
const Product = require('../models/Product'); 

const getAllProducts = asyncHandler(async (req, res) => {
    const filter = {};
    if (req.query.includeInactive !== 'true' && req.query.all !== 'true') {
        filter.isActive = { $ne: false };
    }
    const products = await Product.find(filter).populate('category', 'name_en translations').sort({ createdAt: -1 });
    res.json(products);
});

const createProduct = asyncHandler(async (req, res) => {
    const newProduct = new Product(req.body);
    const savedProduct = await newProduct.save();
    await savedProduct.populate('category', 'name_en translations');
    res.status(201).json(savedProduct);
});

const updateProduct = asyncHandler(async (req, res) => {
    const updatedProduct = await Product.findByIdAndUpdate(
        req.params.id,
        req.body,
        { returnDocument: 'after', runValidators: true } 
    ).populate('category', 'name_en translations');

    if (!updatedProduct) {
        res.status(404);
        throw new Error('Product not found');
    }

    res.json(updatedProduct);
});

const deleteProduct = asyncHandler(async (req, res) => {
    const deletedProduct = await Product.findByIdAndDelete(req.params.id);
    
    if (!deletedProduct) {
        res.status(404);
        throw new Error('Product not found');
    }

    res.json({ message: 'Product has successfully deleted' });
});

module.exports = { getAllProducts, createProduct, updateProduct, deleteProduct }