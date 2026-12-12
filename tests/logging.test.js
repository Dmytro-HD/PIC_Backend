const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const express = require('express');
const { createLogger } = require('../utils/logger');
const { createRequestLogger } = require('../middleware/requestLogger');
const { errorHandler } = require('../middleware/errorHandler');
const { createApp } = require('../app');

function capture(level = 'debug') {
  const records = [];
  const logger = createLogger({ write: line => records.push(JSON.parse(line)) }, level);
  return { records, logger };
}

async function serve(t, app) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

test('Render root probes return 200 and produce info records instead of 404 warnings', async t => {
  const { logger, records } = capture();
  const url = await serve(t, createApp({ logger }));
  const head = await fetch(url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const get = await fetch(url);
  assert.equal(get.status, 200);
  assert.deepEqual(await get.json(), { status: 'ok', service: 'pic-backend' });
  assert.deepEqual(records.map(record => record.level), ['info', 'info']);
});

test('real app: UUID correlation, CORS, 401, 404 and malformed JSON; no secrets in logs', async t => {
  const { logger, records } = capture();
  const url = await serve(t, createApp({ logger }));
  const requestId = '11111111-2222-4333-8444-555555555555';
  const missing = await fetch(`${url}/api/missing?token=query-secret`, {
    headers: { 'X-Request-ID': requestId, Authorization: 'Bearer header-secret', Cookie: 'cookie-secret' },
  });
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('cache-control'), 'no-store');
  assert.equal(missing.headers.get('x-request-id'), requestId);
  assert.match(missing.headers.get('access-control-expose-headers'), /X-Request-ID/i);
  assert.equal((await missing.json()).requestId, requestId);
  const unauthorized = await fetch(`${url}/api/products`);
  assert.equal(unauthorized.status, 401);
  assert.equal((await unauthorized.json()).message, 'Не авторизовано, немає токена');
  const malformed = await fetch(`${url}/api/users/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'invalid-header-secret' },
    body: '{"password":"body-secret",',
  });
  assert.equal(malformed.status, 400);
  assert.match(malformed.headers.get('x-request-id'), /^[a-f\d-]{36}$/i);
  assert.equal((await malformed.json()).message, 'Некоректний JSON у запиті');
  const preflight = await fetch(`${url}/api/products`, {
    method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Headers': 'x-request-id' },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /x-request-id/i);
  assert.equal(records.length, 4);
  assert.deepEqual(records.map(record => record.level), ['warn', 'warn', 'warn', 'info']);
  assert.equal(records[0].requestId, requestId);
  assert.equal(records[0].req.path, '/api/missing');
  for (const record of records) {
    assert.equal(typeof record.durationMs, 'number');
    assert.ok(!Number.isNaN(Date.parse(record.time)));
  }
  assert.doesNotMatch(JSON.stringify(records), /query-secret|header-secret|cookie-secret|body-secret|invalid-header-secret/);
});

test('500 is recorded once with a stack and a safe response, validation and duplicates are 4xx', async t => {
  const { logger, records } = capture();
  const app = express();
  app.use(createRequestLogger(logger));
  app.get('/failure', () => { throw new Error('mongodb://user:password-secret@host/db'); });
  app.get('/validation', () => { const err = new Error('private-input'); err.name = 'ValidationError'; throw err; });
  app.get('/duplicate', () => { const err = new Error('private-input'); err.code = 11000; throw err; });
  app.use(errorHandler);
  const url = await serve(t, app);
  const failed = await fetch(`${url}/failure`);
  assert.equal(failed.status, 500);
  assert.deepEqual(await failed.json(), { message: 'Внутрішня помилка сервера', requestId: failed.headers.get('x-request-id') });
  assert.equal((await fetch(`${url}/validation`)).status, 400);
  assert.equal((await fetch(`${url}/duplicate`)).status, 409);
  assert.deepEqual(records.map(record => record.level), ['error', 'warn', 'warn']);
  assert.equal(records[0].err.type, 'Error');
  assert.match(records[0].err.stack, /logging.test.js/);
  assert.doesNotMatch(JSON.stringify(records), /password-secret|private-input/);
});

test('aborted request produces one warning with correlation', async t => {
  const { logger, records } = capture();
  const app = express();
  app.use(createRequestLogger(logger));
  let enter;
  const entered = new Promise(resolve => { enter = resolve; });
  app.get('/slow', (req, res) => { enter(res); });
  const url = await serve(t, app);
  const request = http.get(`${url}/slow`);
  request.on('error', () => {});
  const response = await entered;
  const closed = once(response, 'close');
  request.destroy();
  await closed;
  assert.equal(records.length, 1);
  assert.equal(records[0].level, 'warn');
  assert.equal(records[0].msg, 'http.request.aborted');
  assert.ok(records[0].requestId);
});

test('level filtering and redaction do not expose credentials or error payloads', () => {
  const { logger, records } = capture('warn');
  logger.debug('hidden');
  logger.info('hidden');
  logger.error({ password: 'secret', user: { token: 'secret', passwordHash: 'secret' },
    err: new Error('secret'), req: { headers: { authorization: 'secret' }, body: { password: 'secret' } } }, 'safe.event');
  assert.equal(records.length, 1);
  assert.doesNotMatch(JSON.stringify(records), /secret/);
});

test('current profile returns fresh company and store assignments without credentials', async t => {
  const { User } = require('../models/User');
  const jwt = require('jsonwebtoken');
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'logging-tests-only-secret';
  t.after(() => { if (previousSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previousSecret; });
  t.mock.method(User, 'findById', () => ({ select: async () => ({
    _id: 'user-id', name: 'User', role: 'user', company: 'Updated brand', networks: ['store-id'], passwordHash: 'private-hash',
  }) }));
  const { logger } = capture();
  const url = await serve(t, createApp({ logger }));
  const token = jwt.sign({ id: 'user-id' }, process.env.JWT_SECRET);
  const response = await fetch(`${url}/api/users/me`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { _id: 'user-id', name: 'User', role: 'user', company: 'Updated brand', networks: ['store-id'], canViewAllNetworks: false, visitSchedule: [] });
});
