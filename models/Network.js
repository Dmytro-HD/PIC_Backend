const mongoose = require('mongoose');

const networkSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  address: { type: String },
  activeMatrixId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssortmentMatrix', default: null }
}, { 
  timestamps: true 
});

module.exports = mongoose.model('Network', networkSchema);
