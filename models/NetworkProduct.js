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

module.exports = mongoose.model('NetworkProduct', networkProductSchema);