const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    networkId: { type: mongoose.Schema.Types.ObjectId, ref: 'Network', required: true },
    title: { type: String, trim: true, required: true, maxlength: 120 },
    ready: { type: Boolean, default: false },
}, { timestamps: true });
schema.index({ networkId: 1, title: 1 }, { unique: true });
module.exports = mongoose.model('AssortmentMatrix', schema);
