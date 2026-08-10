const mongoose = require('mongoose');
const { Schema } = mongoose;

const productSchema = new Schema({
  company: { 
    type: String,
    required: true,
    trim: true
  },
  
  name_en: { 
    type: String,
    required: true,
    trim: true
  },
  
  barcode: { 
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  
  translations: {
    type: Map,
    of: String,
    default: {}
  },

  volume: {
    type: Number,
  },
  
  image: {
    type: String, 
    default: null
  },
  
  articles: {
    type: Map,
    of: String,
    default: {}
  },
  
  category: {
    type: Schema.Types.ObjectId,
    ref: 'Category', 
    required: true
  },

  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true 
});

module.exports = mongoose.model('Product', productSchema);