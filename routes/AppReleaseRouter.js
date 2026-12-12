const express = require('express');
const asyncHandler = require('express-async-handler');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const AppRelease = require('../models/AppRelease');
const drive = require('../services/driveReleases');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();
router.use(protect);
const publicRelease = release => release ? {
  id: String(release._id), version: release.version, versionCode: release.versionCode,
  changelog: release.changelog, size: release.size, sha256: release.sha256,
  packageName: release.packageName, publishedAt: release.createdAt,
} : null;

router.get('/latest', asyncHandler(async (req, res) => {
  res.json(publicRelease(await AppRelease.findOne().sort({ versionCode: -1 }).lean()));
}));

router.get('/files', authorize('admin'), asyncHandler(async (req, res) => {
  res.json(await drive.listFiles());
}));

router.post('/', authorize('admin'), asyncHandler(async (req, res) => {
  const { version, versionCode, changelog, fileId } = req.body || {};
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?$/.test(version) || version.length > 40 ||
      !Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2100000000 ||
      typeof changelog !== 'string' || !changelog.trim() || changelog.length > 6000) {
    throw drive.fail(400, 'Вкажіть версію, цілий versionCode та опис змін (до 6000 символів)');
  }
  const latest = await AppRelease.findOne().sort({ versionCode: -1 }).lean();
  if (latest && versionCode <= latest.versionCode) throw drive.fail(409, 'versionCode має бути більшим за опубліковану версію');
  const inspected = await drive.inspectFile(fileId);
  // Immutable rows and a descending versionCode query avoid an older concurrent publication replacing a newer release.
  const release = await AppRelease.create({ version, versionCode, changelog: changelog.trim(), ...inspected });
  res.status(201).json(publicRelease(release));
}));

router.get('/:id/apk', asyncHandler(async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw drive.fail(404, 'Оновлення не знайдено');
  const release = await AppRelease.findById(req.params.id).lean();
  if (!release) throw drive.fail(404, 'Оновлення не знайдено');
  const file = await drive.getFile(release.fileId);
  if (file.md5Checksum !== release.md5 || Number(file.size) !== release.size) {
    throw drive.fail(409, 'Опублікований APK було змінено. Зверніться до адміністратора');
  }
  const stream = await drive.openFile(release.fileId);
  let size = 0;
  const limiter = new Transform({ transform(chunk, encoding, callback) {
    size += chunk.length;
    callback(size > release.size ? new Error('APK size changed') : null, chunk);
  } });
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Length', release.size);
  res.setHeader('Content-Disposition', `attachment; filename="PIC-Report-${release.versionCode}.apk"`);
  const abort = () => stream.destroy();
  res.once('close', abort);
  try { await pipeline(stream, limiter, res); }
  finally { res.off('close', abort); stream.destroy(); }
}));

router.use((error, req, res, next) => {
  if (!error.safeReleaseError || res.headersSent) return next(error);
  res.err = error;
  res.status(error.status).json({ message: error.message, requestId: req.id });
});

module.exports = router;
