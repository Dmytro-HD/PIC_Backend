const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  version: { type: String, required: true, maxlength: 40 },
  versionCode: { type: Number, required: true, unique: true, min: 1 },
  changelog: { type: String, required: true, maxlength: 6000 },
  fileId: { type: String, required: true },
  fileName: { type: String, required: true },
  size: { type: Number, required: true },
  sha256: { type: String, required: true },
  md5: { type: String, required: true },
  packageName: { type: String, default: 'com.dimahd_dev.pic_report', immutable: true },
}, { timestamps: true });

module.exports = mongoose.model('AppRelease', schema);
