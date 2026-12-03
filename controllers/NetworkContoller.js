const asyncHandler = require('express-async-handler');
const Network = require('../models/Network'); 
const { networkScope } = require('../utils/networkAccess');

const getAllNetworks = asyncHandler(async (req, res) => {
    const networks = await Network.find(networkScope(req.user)).sort({ createdAt: -1 });
    res.json(networks);
});

const createNetwork = asyncHandler(async (req, res) => {
    const newNetwork = new Network({ name: req.body.name, address: req.body.address });
    const savedNetwork = await newNetwork.save();
    res.status(201).json(savedNetwork);
});

const updateNetwork = asyncHandler(async (req, res) => {
    const updatedNetwork = await Network.findByIdAndUpdate(
        req.params.id,
        { $set: { name: req.body.name, address: req.body.address } },
        { returnDocument: 'after', runValidators: true } 
    );

    if (!updatedNetwork) {
        res.status(404);
        throw new Error('Network not found');
    }

    res.json(updatedNetwork);
});

const deleteNetwork = asyncHandler(async (req, res) => {
    const deletedNetwork = await Network.findByIdAndDelete(req.params.id);
    
    if (!deletedNetwork) {
        res.status(404);
        throw new Error('Network not found');
    }

    res.json({ message: 'Network has successfully deleted' });
});

module.exports = { getAllNetworks, createNetwork, updateNetwork, deleteNetwork };
