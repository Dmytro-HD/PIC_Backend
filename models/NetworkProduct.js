const mongoose = require('mongoose');

const networkProductSchema = new mongoose.Schema({
  networkId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Network', 
    required: true 
  },
  productId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Product', 
    required: true 
  },
}, { 
  timestamps: true 
});

networkProductSchema.index({ networkId: 1, productId: 1 }, { unique: true });

module.exports = mongoose.model('NetworkProduct', networkProductSchema);