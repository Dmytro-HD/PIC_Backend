const Network = require('../models/Network');
const NetworkProduct = require('../models/NetworkProduct');
const MatrixProduct = require('../models/MatrixProduct');
const { networkScope, canViewNetwork } = require('../utils/networkAccess');

const fail = (status, message) => { const error = new Error(message); error.statusCode = status; throw error; };
const matrixId = network => String(network.activeMatrixId || '');
const assertExpected = (network, expected) => {
    if (expected !== undefined && expected !== null && typeof expected !== 'string') fail(400, 'Некоректна поточна матриця');
    if (expected !== undefined && String(expected || '') !== matrixId(network)) {
        fail(409, 'Активна матриця змінилася. Оновіть дані та повторіть дію.');
    }
};
async function getNetwork(user, id, expected) {
    if (!canViewNetwork(user, id)) fail(403, 'Немає доступу до цього магазину');
    const network = await Network.findById(id);
    if (!network) fail(404, 'Магазин не знайдено');
    assertExpected(network, expected);
    return network;
}
function selection(network) {
    return network.activeMatrixId
        ? { model: MatrixProduct, filter: { networkId: network._id, matrixId: network.activeMatrixId } }
        : { model: NetworkProduct, filter: { networkId: network._id } };
}
async function getActiveLinks(user, filter = {}) {
    const networks = await Network.find(networkScope(user)).select('_id activeMatrixId');
    const legacyIds = networks.filter(n => !n.activeMatrixId).map(n => n._id);
    const matrixPairs = networks.filter(n => n.activeMatrixId).map(n => ({ networkId: n._id, matrixId: n.activeMatrixId }));
    const [legacy, matrices] = await Promise.all([
        legacyIds.length ? NetworkProduct.find({ ...filter, networkId: { $in: legacyIds } }) : [],
        matrixPairs.length ? MatrixProduct.find({ ...filter, $or: matrixPairs }) : [],
    ]);
    return [...legacy, ...matrices].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}
async function getActiveLink(user, id) {
    const [legacy, matrix] = await Promise.all([NetworkProduct.findById(id), MatrixProduct.findById(id)]);
    const link = matrix || legacy;
    if (!link) fail(404, 'Товар у матриці не знайдено');
    const network = await getNetwork(user, link.networkId);
    assertExpected(network, link.matrixId || null);
    return { link, ...selection(network) };
}
module.exports = { fail, assertExpected, getNetwork, selection, getActiveLinks, getActiveLink };
