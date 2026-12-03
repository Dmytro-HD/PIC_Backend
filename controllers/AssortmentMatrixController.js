const asyncHandler = require('express-async-handler');
const Network = require('../models/Network');
const AssortmentMatrix = require('../models/AssortmentMatrix');
const MatrixProduct = require('../models/MatrixProduct');
const { getNetwork, selection, fail } = require('../services/assortment');

const titleFrom = value => {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 120) {
        fail(400, 'Вкажіть назву матриці (до 120 символів)');
    }
    return value.trim();
};
const getMatrices = asyncHandler(async (req, res) => {
    const network = await getNetwork(req.user, req.params.networkId);
    const matrices = await AssortmentMatrix.find({ networkId: network._id, ready: true }).sort({ createdAt: 1 });
    res.json({ activeMatrixId: network.activeMatrixId || null, matrices });
});
const createMatrix = asyncHandler(async (req, res) => {
    const network = await getNetwork(req.user, req.params.networkId, req.body.expectedMatrixId);
    const title = titleFrom(req.body.title);
    if (req.body.copyFromActive !== undefined && typeof req.body.copyFromActive !== 'boolean') fail(400, 'Некоректний режим копіювання');
    const { model, filter } = selection(network);
    const links = req.body.copyFromActive === false ? [] : await model.find(filter);
    const matrix = await AssortmentMatrix.create({ networkId: network._id, title });
    // An incomplete copy is never listed or activated; the current assortment stays intact.
    const ids = [...new Set(links.map(link => String(link.productId)))];
    try {
        if (ids.length) await MatrixProduct.insertMany(ids.map(productId => ({ networkId: network._id, matrixId: matrix._id, productId })));
        matrix.ready = true;
        await matrix.save();
    } catch (error) {
        // Only discard the newly created, inactive draft. Existing versions are untouched.
        await MatrixProduct.deleteMany({ matrixId: matrix._id });
        await AssortmentMatrix.deleteOne({ _id: matrix._id, ready: false });
        throw error;
    }
    res.status(201).json(matrix);
});
const activateMatrix = asyncHandler(async (req, res) => {
    if (!Object.hasOwn(req.body, 'matrixId') || !Object.hasOwn(req.body, 'expectedMatrixId')) fail(400, 'Вкажіть обрану та поточну матрицю');
    if (req.body.matrixId !== null && typeof req.body.matrixId !== 'string') fail(400, 'Некоректна матриця');
    const network = await getNetwork(req.user, req.params.networkId, req.body.expectedMatrixId);
    const matrixId = req.body.matrixId || null;
    if (matrixId && !await AssortmentMatrix.findOne({ _id: matrixId, networkId: network._id, ready: true })) {
        fail(404, 'Матрицю цього магазину не знайдено');
    }
    const updated = await Network.findOneAndUpdate({ _id: network._id, activeMatrixId: network.activeMatrixId || null },
        { $set: { activeMatrixId: matrixId } }, { returnDocument: 'after', runValidators: true });
    if (!updated) fail(409, 'Активна матриця змінилася. Оновіть дані.');
    res.json(updated);
});
module.exports = { getMatrices, createMatrix, activateMatrix };
