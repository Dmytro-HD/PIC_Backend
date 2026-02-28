const mongoose = require('mongoose');

const networkSchema = new mongoose.Schema({
  name: { type: String, required: true }, 
  address: { type: String }, 
  image: { type: String }
}, { 
  timestamps: true 
});

module.exports = mongoose.model('Network', networkSchema);