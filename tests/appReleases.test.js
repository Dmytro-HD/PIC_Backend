const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { Readable } = require('node:stream');
const { createHash } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { GoogleAuth } = require('google-auth-library');
const { User } = require('../models/User');
const AppRelease = require('../models/AppRelease');
const drive = require('../services/driveReleases');
const { createApp } = require('../app');
const { createLogger } = require('../utils/logger');

async function fixture(t) {
  const previous = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'app-release-tests-only';
  t.after(() => { if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; });
  const state = { role: 'admin', latest: null, records: [] };
  t.mock.method(User, 'findById', () => ({ select: async () => ({ _id: 'actor', role: state.role }) }));
  t.mock.method(AppRelease, 'findOne', () => ({ sort: () => ({ lean: async () => state.latest }) }));
  t.mock.method(AppRelease, 'create', async input => {
    const record = { _id: '507f1f77bcf86cd799439011', packageName: 'com.dimahd_dev.pic_report', ...input };
    state.records.push(record); state.latest = record; return record;
  });
  const server = createApp({ logger: createLogger(undefined, 'silent') }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/app-releases`;
  const token = jwt.sign({ id: 'actor' }, process.env.JWT_SECRET);
  const request = (path = '', body) => fetch(`${url}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  });
  return { state, request, url };
}

test('release publication is admin-only, strictly increasing, and latest does not expose Drive IDs', async t => {
  const { state, request, url } = await fixture(t);
  let inspections = 0;
  t.mock.method(drive, 'listFiles', async () => []);
  t.mock.method(drive, 'inspectFile', async () => {
    inspections++;
    return { fileId: 'private-drive-file', fileName: 'app.apk', size: 10, sha256: 'a'.repeat(64), md5: 'b'.repeat(32) };
  });
  const valid = { version: '2.2.0', versionCode: 3, changelog: 'Оновлення', fileId: 'private-drive-file' };
  assert.equal((await fetch(`${url}/latest`)).status, 401);
  assert.equal(await (await request('/latest')).json(), null);
  for (const role of ['user', 'company', 'guest']) {
    state.role = role;
    assert.equal((await request('', valid)).status, 403);
    assert.equal((await request('/files')).status, 403);
  }
  state.role = 'admin';
  for (const invalid of [{ versionCode: '3' }, { version: 'wrong' }, { changelog: ' ' }, { versionCode: -1 }]) {
    assert.equal((await request('', { ...valid, ...invalid })).status, 400);
  }
  assert.equal(inspections, 0);
  const published = await request('', valid);
  assert.equal(published.status, 201);
  assert.equal(inspections, 1);
  assert.equal((await request('', valid)).status, 409);
  assert.equal((await request('', { ...valid, versionCode: 2 })).status, 409);
  const latest = await (await request('/latest')).json();
  assert.equal(latest.versionCode, 3);
  assert.equal(latest.sha256, 'a'.repeat(64));
  assert.equal(latest.packageName, 'com.dimahd_dev.pic_report');
  assert.equal('fileId' in latest, false);
  assert.equal('md5' in latest, false);
});

test('APK downloads require authentication and reject changed Drive files before streaming', async t => {
  const { request, url } = await fixture(t);
  const id = '507f1f77bcf86cd799439011';
  const release = { _id: id, fileId: 'private-drive-file', md5: 'b'.repeat(32), size: 4, versionCode: 3 };
  t.mock.method(AppRelease, 'findById', () => ({ lean: async () => release }));
  let opened = 0;
  const metadata = { md5Checksum: release.md5, size: 4 };
  t.mock.method(drive, 'getFile', async () => metadata);
  t.mock.method(drive, 'openFile', async () => { opened++; return Readable.from([Buffer.from('test')]); });
  assert.equal((await fetch(`${url}/${id}/apk`)).status, 401);
  assert.equal((await request('/invalid/apk')).status, 404);
  const downloaded = await request(`/${id}/apk`);
  assert.equal(downloaded.status, 200);
  assert.equal(downloaded.headers.get('content-length'), '4');
  assert.equal(await downloaded.text(), 'test');
  metadata.md5Checksum = 'changed';
  assert.equal((await request(`/${id}/apk`)).status, 409);
  assert.equal(opened, 1);
});

test('Drive inspection hashes streamed APKs and rejects outside-folder, partial and changed files', async t => {
  const previous = process.env.GOOGLE_DRIVE_RELEASES_FOLDER_ID;
  process.env.GOOGLE_DRIVE_RELEASES_FOLDER_ID = 'test-folder-1234';
  t.after(() => { if (previous === undefined) delete process.env.GOOGLE_DRIVE_RELEASES_FOLDER_ID; else process.env.GOOGLE_DRIVE_RELEASES_FOLDER_ID = previous; });
  let bytes = Buffer.from('504b030461706b2d74657374', 'hex');
  const metadata = { id: 'test-file-123456', name: 'app.apk', size: String(bytes.length), parents: ['test-folder-1234'], md5Checksum: createHash('md5').update(bytes).digest('hex') };
  t.mock.method(GoogleAuth.prototype, 'getClient', async () => ({ request: async options => ({
    data: options.params.alt === 'media' ? Readable.from([bytes.subarray(0, 1), bytes.subarray(1)]) : metadata,
  }) }));
  const checked = await drive.inspectFile(metadata.id);
  assert.equal(checked.sha256, createHash('sha256').update(bytes).digest('hex'));
  assert.equal(checked.size, bytes.length);
  metadata.parents = ['another-folder'];
  await assert.rejects(drive.inspectFile(metadata.id), /Оберіть APK/);
  metadata.parents = ['test-folder-1234'];
  bytes = bytes.subarray(0, bytes.length - 1);
  await assert.rejects(drive.inspectFile(metadata.id), /Перевірка APK/);
  bytes = Buffer.alloc(Number(metadata.size), 0);
  await assert.rejects(drive.inspectFile(metadata.id), /Перевірка APK/);
  await assert.rejects(drive.inspectFile('../outside'), /ідентифікатор/);
});
