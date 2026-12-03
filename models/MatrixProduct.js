const mongoose = require('mongoose');

const schema = new mongoose.Schema({
    networkId: { type: mongoose.Schema.Types.ObjectId, ref: 'Network', required: true },
    matrixId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssortmentMatrix', required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
}, { timestamps: true });
schema.index({ matrixId: 1, productId: 1 }, { unique: true });
schema.index({ networkId: 1, matrixId: 1 });
module.exports = mongoose.model('MatrixProduct', schema);
