const asyncHandler = require('express-async-handler');
const { canViewNetwork } = require('../utils/networkAccess');
const { getNetwork, selection, getActiveLinks, getActiveLink, fail } = require('../services/assortment');

const getAllNetworkProducts = asyncHandler(async (req, res) => res.json(await getActiveLinks(req.user)));

const createNetworkProduct = asyncHandler(async (req, res) => {
    const network = await getNetwork(req.user, req.body.networkId, req.body.expectedMatrixId);
    const { model, filter } = selection(network);
    const link = await model.findOneAndUpdate({ ...filter, productId: req.body.productId },
        { $setOnInsert: { ...filter, productId: req.body.productId } },
        { upsert: true, returnDocument: 'after', runValidators: true });
    res.status(201).json(link);
});

const updateNetworkProduct = asyncHandler(async (req, res) => {
    const { link, model, filter } = await getActiveLink(req.user, req.params.id);
    if (req.body.networkId && String(req.body.networkId) !== String(link.networkId)) fail(400, 'Створіть прив’язку для іншого магазину окремо');
    const updated = await model.findOneAndUpdate({ ...filter, _id: link._id }, { $set: { productId: req.body.productId } },
        { returnDocument: 'after', runValidators: true });
    res.json(updated);
});

const getProductsByNetwork = asyncHandler(async (req, res) => {
    const network = await getNetwork(req.user, req.params.networkId || req.params.id);
    const { model, filter } = selection(network);
    const links = await model.find(filter).populate('productId');
    res.json(links.filter(link => link.productId && (req.query.includeInactive === 'true' || req.query.all === 'true' || link.productId.isActive !== false))
        .map(link => ({ linkId: link._id, ...link.productId._doc })));
});

const deleteNetworkProduct = asyncHandler(async (req, res) => {
    const { link, model, filter } = await getActiveLink(req.user, req.params.id);
    await model.deleteOne({ ...filter, _id: link._id });
    res.json({ message: 'Товар успішно відкріплено від точки' });
});

const copyNetworkProducts = asyncHandler(async (req, res) => {
    const { sourceNetworkId, targetNetworkId, mode = 'append' } = req.body;
    if (!sourceNetworkId || !targetNetworkId || !['append', 'replace'].includes(mode)) fail(400, 'Виберіть джерело, цільову точку та режим копіювання');
    if (String(sourceNetworkId) === String(targetNetworkId)) fail(400, 'Джерело та ціль не можуть бути однаковими');
    const source = selection(await getNetwork(req.user, sourceNetworkId, req.body.expectedSourceMatrixId));
    const target = selection(await getNetwork(req.user, targetNetworkId, req.body.expectedMatrixId));
    const sourceLinks = await source.model.find(source.filter);
    const existing = await target.model.find(target.filter);
    const sourceIds = new Set(sourceLinks.map(link => String(link.productId)));
    const existingIds = new Set(existing.map(link => String(link.productId)));
    const toInsert = [...sourceIds].filter(id => !existingIds.has(id)).map(productId => ({ ...target.filter, productId }));
    // Insert first, so a failed copy never clears the target assortment.
    if (toInsert.length) await target.model.insertMany(toInsert);
    if (mode === 'replace') {
        const removeIds = existing.filter(link => !sourceIds.has(String(link.productId))).map(link => link._id);
        if (removeIds.length) await target.model.deleteMany({ ...target.filter, _id: { $in: removeIds } });
    }
    res.json({ count: toInsert.length, message: `Асортимент скопійовано (${sourceIds.size} товарів у джерелі)` });
});

const getNetworksByProduct = asyncHandler(async (req, res) => {
    res.json((await getActiveLinks(req.user, { productId: req.params.productId })).map(link => link.networkId));
});

const updateProductNetworks = asyncHandler(async (req, res) => {
    const { productId } = req.params;
    const { networkIds = [], expectedMatrixIds = {} } = req.body;
    if (!expectedMatrixIds || typeof expectedMatrixIds !== 'object' || Array.isArray(expectedMatrixIds)) fail(400, 'Некоректний список матриць');
    if (!Array.isArray(networkIds) || networkIds.some(id => typeof id !== 'string')) fail(400, 'Некоректний список магазинів');
    if (networkIds.some(id => !canViewNetwork(req.user, id))) fail(403, 'Немає доступу до одного з магазинів');
    const existing = await getActiveLinks(req.user, { productId });
    const affectedIds = [...new Set([...networkIds, ...existing.map(link => String(link.networkId))])];
    const networks = await Promise.all(affectedIds.map(id => getNetwork(req.user, id, expectedMatrixIds[id])));
    const targets = new Set(networkIds);
    for (const network of networks) {
        const { model, filter } = selection(network);
        if (targets.has(String(network._id))) {
            await model.updateOne({ ...filter, productId }, { $setOnInsert: { ...filter, productId } }, { upsert: true, runValidators: true });
        } else {
            await model.deleteMany({ ...filter, productId });
        }
    }
    res.json({ message: 'Прив’язку товару до точок продажу оновлено' });
});

module.exports = { getAllNetworkProducts, createNetworkProduct, updateNetworkProduct, deleteNetworkProduct,
    getProductsByNetwork, copyNetworkProducts, getNetworksByProduct, updateProductNetworks };
