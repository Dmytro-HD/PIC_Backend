const mongoose = require('mongoose');
const { Schema } = mongoose;

const ROLES = {
  ADMIN: 'admin',
  COMPANY: 'company',
  USER: 'user',
  GUEST: 'guest' 
};

const userSchema = new Schema({
  name: { 
    type: String, 
    required: true, 
    trim: true 
  },
  
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  
  passwordHash: { 
    type: String, 
    required: function() {
      return this.role !== ROLES.GUEST;
    }
  },
  
  role: { 
    type: String, 
    enum: Object.values(ROLES),
    default: ROLES.GUEST,
    required: true
  },
  
  company: {
    type: String,
    trim: true
  },

  canViewAllNetworks: { type: Boolean, default: false },
  visitSchedule: [{
    _id: false,
    networkId: { type: Schema.Types.ObjectId, ref: 'Network', required: true },
    weekdays: [{ type: Number, enum: [1, 2, 3, 4, 5, 6, 7] }],
  }],

  networks: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Network'
  }]
}, {
  timestamps: true
});

userSchema.pre('validate', function() {
  if (this.role === ROLES.USER && !this.company) {
    throw new Error("Користувач (user) обов'язково повинен мати прив'язану фірму (company).");
  }
});

const User = mongoose.model('User', userSchema);

module.exports = { User, ROLES };
