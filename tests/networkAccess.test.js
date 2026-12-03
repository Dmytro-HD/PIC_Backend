const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const Network = require('../models/Network');
const NetworkProduct = require('../models/NetworkProduct');
const { createApp } = require('../app');
const { createLogger } = require('../utils/logger');

async function fixture(t) {
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = 'network-access-tests-only';
    t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
    const state = { actor: { _id: 'actor', role: 'user', company: 'Brand', networks: ['mine'] } };
    t.mock.method(User, 'findById', id => ({ select: async () => id === 'actor' ? state.actor : { _id: id, role: 'user', company: 'Brand' } }));
    const server = createApp({ logger: createLogger(undefined, 'silent') }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ id: 'actor' }, process.env.JWT_SECRET);
    const request = (path, body) => fetch(`${url}${path}`, { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        ...(body ? { method: 'PUT', body: JSON.stringify(body) } : {}) });
    return { state, request, url };
}

test('store and assortment reads enforce assigned stores; admins and explicit grants can view all', async t => {
    const { state, request, url } = await fixture(t);
    const storeScopes = [];
    const linkScopes = [];
    t.mock.method(Network, 'find', filter => { storeScopes.push(filter); return { sort: async () => [], select: async () => (filter._id?.$in || ['mine', 'other']).map(_id => ({ _id })) }; });
    t.mock.method(Network, 'findById', async _id => ({ _id }));
    t.mock.method(NetworkProduct, 'find', filter => {
        linkScopes.push(filter);
        return Object.assign(Promise.resolve([]), { sort: async () => [], populate: async () => [] });
    });
    assert.equal((await fetch(`${url}/api/networks`)).status, 401);
    await request('/api/networks');
    await request('/api/network-products');
    assert.deepEqual(storeScopes.at(-1), { _id: { $in: ['mine'] } });
    assert.deepEqual(linkScopes.at(-1), { networkId: { $in: ['mine'] } });
    assert.equal((await request('/api/network-products/other/products')).status, 403);
    assert.equal((await request('/api/networks/other/products')).status, 403);
    assert.equal((await request('/api/networks/mine/products')).status, 200);
    assert.deepEqual(linkScopes.at(-1), { networkId: 'mine' });
    for (const actor of [{ role: 'user', canViewAllNetworks: true }, { role: 'admin' }]) {
        state.actor = { _id: 'actor', networks: [], ...actor };
        await request('/api/networks');
        await request('/api/network-products');
        assert.deepEqual(storeScopes.at(-1), {});
        assert.deepEqual(linkScopes.at(-1), { networkId: { $in: ['mine', 'other'] } });
    }
    state.actor = { _id: 'actor', role: 'user', networks: [] };
    await request('/api/networks');
    assert.deepEqual(storeScopes.at(-1), { _id: { $in: [] } });
});

test('only an administrator can grant all-store access; company managers cannot escalate roles or use update operators', async t => {
    const { state, request } = await fixture(t);
    const updates = [];
    t.mock.method(User, 'findOneAndUpdate', (filter, update) => {
        updates.push({ filter, update });
        return { select: async () => ({ _id: 'target', role: 'user', company: 'Brand', ...update.$set }) };
    });
    state.actor = { _id: 'actor', role: 'admin', networks: [] };
    const granted = await request('/api/users/target', { canViewAllNetworks: true, visitSchedule: [{ networkId: 'mine', weekdays: [1, 3] }] });
    assert.equal(granted.status, 200);
    assert.equal((await granted.json()).canViewAllNetworks, true);
    assert.deepEqual(updates.at(-1).update.$set.visitSchedule, [{ networkId: 'mine', weekdays: [1, 3] }]);
    assert.equal((await request('/api/users/target', { canViewAllNetworks: 'true' })).status, 400);
    state.actor = { _id: 'actor', role: 'company', company: 'Brand', networks: ['mine'] };
    const count = updates.length;
    assert.equal((await request('/api/users/target', { canViewAllNetworks: true })).status, 403);
    assert.equal((await request('/api/users/target', { role: 'admin' })).status, 403);
    assert.equal((await request('/api/users/target', { networks: ['other'] })).status, 403);
    assert.equal(updates.length, count);
    assert.equal((await request('/api/users/target', { $set: { canViewAllNetworks: true } })).status, 200);
    assert.deepEqual(updates.at(-1).update.$set, {});
    assert.equal((await request('/api/users/target', { name: 'Updated' })).status, 200);
    assert.deepEqual(updates.at(-1).filter, { _id: 'target', role: 'user', company: 'Brand' });
});

test('visit schedules validate weekdays and use safe defaults for existing users', async () => {
    const base = { name: 'Test', username: 'schedule-test', role: 'user', company: 'Brand', passwordHash: 'test-only', networks: [] };
    const user = new User(base);
    assert.equal(user.canViewAllNetworks, false);
    assert.deepEqual(user.visitSchedule.toObject(), []);
    await user.validate();
    const invalid = new User({ ...base, visitSchedule: [{ networkId: '507f1f77bcf86cd799439011', weekdays: [0, 8] }] });
    await assert.rejects(invalid.validate());
    const valid = new User({ ...base, visitSchedule: [{ networkId: '507f1f77bcf86cd799439011', weekdays: [1, 7] }] });
    await valid.validate();
});

test('editing product stores preserves links outside the manager scope and a read grant does not allow user writes', async t => {
    const { state, request } = await fixture(t);
    state.actor = { _id: 'actor', role: 'company', company: 'Brand', networks: ['mine'] };
    const queries = [];
    const deleted = [];
    t.mock.method(Network, 'find', () => ({ select: async () => [{ _id: 'mine' }] }));
    t.mock.method(Network, 'findById', async _id => ({ _id }));
    t.mock.method(NetworkProduct, 'find', async filter => {
        queries.push(filter);
        return [{ _id: 'own-link', networkId: 'mine', productId: 'product-id' }];
    });
    t.mock.method(NetworkProduct, 'deleteMany', async filter => { deleted.push(filter); });
    assert.equal((await request('/api/network-products/product/product-id', { networkIds: [] })).status, 200);
    assert.deepEqual(queries[0], { productId: 'product-id', networkId: { $in: ['mine'] } });
    assert.deepEqual(deleted[0], { networkId: 'mine', productId: 'product-id' });
    assert.equal((await request('/api/network-products/product/product-id', { networkIds: ['other'] })).status, 403);
    state.actor = { _id: 'actor', role: 'user', canViewAllNetworks: true, networks: [] };
    assert.equal((await request('/api/network-products/product/product-id', { networkIds: [] })).status, 403);
});
