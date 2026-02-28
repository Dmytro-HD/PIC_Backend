const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  Name: { type: String, required: true },
  NameUkr: { type: String, },
  Category: { type: String, default: 'Не визначено' },
  Image: { type: String, required: true },
  Volume: { type: Number, default: 0 },
  Barcode: { type: String },
  Article: { type: String }
}, { 
});

module.exports = mongoose.model('Product', productSchema);