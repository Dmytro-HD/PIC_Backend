const { test } = require('node:test');
const assert = require('node:assert/strict');
const Network = require('../models/Network');
const NetworkProduct = require('../models/NetworkProduct');
const MatrixProduct = require('../models/MatrixProduct');
const Matrix = require('../models/AssortmentMatrix');
const matrices = require('../controllers/AssortmentMatrixController');
const products = require('../controllers/NetworkProductContoller');

const matches = (doc, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(part => matches(doc, part));
    if (value && typeof value === 'object' && value.$in) return value.$in.map(String).includes(String(doc[key]));
    return String(doc[key] || '') === String(value || '');
});
function fixture(t) {
    const state = {
        networks: [{ _id: 'store', activeMatrixId: null }, { _id: 'other', activeMatrixId: null }],
        legacy: [{ _id: 'old-a', networkId: 'store', productId: 'a' }, { _id: 'old-b', networkId: 'store', productId: 'b' }],
        matrixLinks: [], matrices: [], failInsert: false,
    };
    let sequence = 0;
    const query = rows => Object.assign(Promise.resolve(rows), { sort: async () => rows, select: async () => rows,
        populate: async () => rows.map(row => ({ ...row, productId: { _doc: { _id: row.productId }, isActive: true } })) });
    t.mock.method(Network, 'findById', async id => state.networks.find(n => n._id === String(id)));
    t.mock.method(Network, 'find', filter => query(state.networks.filter(n => matches(n, filter))));
    t.mock.method(Network, 'findOneAndUpdate', async (filter, update) => {
        const network = state.networks.find(n => matches(n, filter));
        if (!network) return null;
        Object.assign(network, update.$set);
        return network;
    });
    t.mock.method(Matrix, 'create', async data => {
        if (state.matrices.some(m => m.title === data.title && m.networkId === data.networkId)) throw Object.assign(new Error('duplicate'), { code: 11000 });
        const doc = { ...data, _id: `matrix-${++sequence}`, ready: false };
        state.matrices.push(doc);
        return { ...doc, save: async function () { Object.assign(doc, { ready: this.ready }); } };
    });
    t.mock.method(Matrix, 'find', filter => query(state.matrices.filter(m => matches(m, filter))));
    t.mock.method(Matrix, 'findOne', async filter => state.matrices.find(m => matches(m, filter)));
    t.mock.method(Matrix, 'deleteOne', async filter => { state.matrices = state.matrices.filter(m => !matches(m, filter)); });
    for (const [model, key] of [[NetworkProduct, 'legacy'], [MatrixProduct, 'matrixLinks']]) {
        t.mock.method(model, 'find', filter => query(state[key].filter(l => matches(l, filter))));
        t.mock.method(model, 'findById', async id => state[key].find(l => l._id === id));
        t.mock.method(model, 'insertMany', async rows => {
            if (state.failInsert) throw new Error('copy failed');
            const inserted = rows.map(row => ({ ...row, _id: `link-${++sequence}` }));
            state[key].push(...inserted); return inserted;
        });
        const update = async (filter, change) => {
            let link = state[key].find(l => matches(l, filter));
            if (!link) { link = { ...change.$setOnInsert, _id: `link-${++sequence}` }; state[key].push(link); }
            return link;
        };
        t.mock.method(model, 'findOneAndUpdate', update);
        t.mock.method(model, 'updateOne', update);
        t.mock.method(model, 'deleteOne', async filter => { state[key] = state[key].filter(l => !matches(l, filter)); });
        t.mock.method(model, 'deleteMany', async filter => { state[key] = state[key].filter(l => !matches(l, filter)); });
    }
    const user = { role: 'admin' };
    const invoke = (handler, body = {}, params = {}, actor = user) => new Promise((resolve, reject) => {
        const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(data) { resolve({ status: this.statusCode, body: data }); } };
        handler({ user: actor, body, params: { networkId: 'store', ...params }, query: {} }, res, reject);
    });
    const activate = (id, expected = null) => invoke(matrices.activateMatrix, { matrixId: id, expectedMatrixId: expected });
    const activeProducts = async () => (await invoke(products.getAllNetworkProducts)).body.filter(l => l.networkId === 'store').map(l => l.productId).sort();
    return { state, invoke, activate, activeProducts };
}

test('named matrices copy the current assortment, edit independently and restore every previous version', async t => {
    const { state, invoke, activate, activeProducts } = fixture(t);
    const initial = structuredClone(state.legacy);
    const first = await invoke(matrices.createMatrix, { title: ' Winter ', expectedMatrixId: null });
    assert.equal(first.status, 201);
    assert.equal(first.body.title, 'Winter');
    assert.equal(state.networks[0].activeMatrixId, null);
    const firstId = first.body._id;
    await activate(firstId);
    assert.deepEqual(await activeProducts(), ['a', 'b']);
    const link = state.matrixLinks.find(l => l.productId === 'a');
    await invoke(products.deleteNetworkProduct, {}, { id: link._id });
    assert.deepEqual(await activeProducts(), ['b']);
    assert.deepEqual(state.legacy, initial);
    const secondId = (await invoke(matrices.createMatrix, { title: 'Empty', copyFromActive: false, expectedMatrixId: firstId })).body._id;
    await activate(secondId, firstId);
    assert.deepEqual(await activeProducts(), []);
    await invoke(products.createNetworkProduct, { networkId: 'store', productId: 'c', expectedMatrixId: secondId });
    assert.deepEqual(await activeProducts(), ['c']);
    await activate(firstId, secondId);
    assert.deepEqual(await activeProducts(), ['b']);
    await activate(null, firstId);
    assert.deepEqual(await activeProducts(), ['a', 'b']);
    await activate(secondId);
    assert.deepEqual(await activeProducts(), ['c']);
    assert.deepEqual(state.legacy, initial);
});

test('matrices enforce store access, readiness, valid titles and stale selection checks', async t => {
    const { state, invoke, activate } = fixture(t);
    await assert.rejects(invoke(matrices.createMatrix, { title: ' ' }), error => error.statusCode === 400);
    await assert.rejects(invoke(matrices.getMatrices, {}, {}, { role: 'company', networks: ['other'] }), error => error.statusCode === 403);
    await assert.rejects(activate('unavailable'), error => error.statusCode === 404);
    const matrix = (await invoke(matrices.createMatrix, { title: 'Ready' })).body._id;
    await activate(matrix);
    await assert.rejects(activate(null, null), error => error.statusCode === 409);
    await assert.rejects(invoke(products.createNetworkProduct, { networkId: 'store', productId: 'x', expectedMatrixId: null }), error => error.statusCode === 409);
    await assert.rejects(invoke(products.deleteNetworkProduct, {}, { id: 'old-a' }), error => error.statusCode === 409);
    state.matrices.push({ _id: 'foreign', networkId: 'other', ready: true, title: 'Other' });
    await assert.rejects(activate('foreign', matrix), error => error.statusCode === 404);
});

test('failed matrix copies leave the current assortment usable and cannot expose a partial matrix', async t => {
    const { state, invoke, activate, activeProducts } = fixture(t);
    state.failInsert = true;
    await assert.rejects(invoke(matrices.createMatrix, { title: 'Failed' }));
    assert.equal(state.networks[0].activeMatrixId, null);
    assert.deepEqual(await activeProducts(), ['a', 'b']);
    assert.deepEqual((await invoke(matrices.getMatrices)).body.matrices, []);
    for (const matrix of state.matrices) await assert.rejects(activate(matrix._id), error => error.statusCode === 404);
    state.failInsert = false;
    assert.equal((await invoke(matrices.createMatrix, { title: 'Failed' })).status, 201);
});

test('copying and global product assignments change only the active version', async t => {
    const { state, invoke, activate, activeProducts } = fixture(t);
    const matrix = (await invoke(matrices.createMatrix, { title: 'New', copyFromActive: false })).body._id;
    await activate(matrix);
    state.legacy.push({ _id: 'source', networkId: 'other', productId: 'source-product' });
    await invoke(products.copyNetworkProducts, { sourceNetworkId: 'other', targetNetworkId: 'store', mode: 'replace', expectedMatrixId: matrix });
    assert.deepEqual(await activeProducts(), ['source-product']);
    await invoke(products.updateProductNetworks, { networkIds: [], expectedMatrixIds: { store: matrix, other: null } }, { productId: 'source-product' });
    assert.deepEqual(await activeProducts(), []);
    assert.equal(state.legacy.filter(l => l.networkId === 'store').length, 2);
    await activate(null, matrix);
    assert.deepEqual(await activeProducts(), ['a', 'b']);
});
