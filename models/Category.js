const mongoose = require('mongoose');
const { Schema } = mongoose;

const categorySchema = new Schema({
  name_en: { 
    type: String, 
    required: true, 
    trim: true,
    unique: true 
  },
  
  translations: {
    type: Map,
    of: String,
    default: {}
  },
  
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Category', categorySchema);