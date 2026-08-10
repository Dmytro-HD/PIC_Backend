const asyncHandler = require('express-async-handler');
const Category = require('../models/Category'); 

const getAllCategories = asyncHandler(async (req, res) => {
    const categories = await Category.find().sort({ createdAt: -1 });
    res.json(categories);
});

const createCategory = asyncHandler(async (req, res) => {
    const newCategory = new Category(req.body);
    const savedCategory = await newCategory.save();
    res.status(201).json(savedCategory);
});

const updateCategory = asyncHandler(async (req, res) => {
    const updatedCategory = await Category.findByIdAndUpdate(
        req.params.id,
        req.body,
        { returnDocument: 'after', runValidators: true } 
    );

    if (!updatedCategory) {
        res.status(404);
        throw new Error('Category not found');
    }

    res.json(updatedCategory);
});

const deleteCategory = asyncHandler(async (req, res) => {
    const deletedCategory = await Category.findByIdAndDelete(req.params.id);
    
    if (!deletedCategory) {
        res.status(404);
        throw new Error('Category not found');
    }

    res.json({ message: 'Category has successfully deleted' });
});

module.exports = { getAllCategories, createCategory, updateCategory, deleteCategory }