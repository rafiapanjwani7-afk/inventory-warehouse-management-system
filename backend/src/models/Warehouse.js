
const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },

  location: {
    type: String,
    required: true,
    trim: true
  },

  city: {
    type: String,
    trim: true,
    maxlength: 100
  },

  address: {
    type: String,
    trim: true,
    maxlength: 500
  },

  // Legacy field: preserve existing MongoDB assignments during migration.
  manager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },

  // New field: supports multiple managers per warehouse.
  managers: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],

  capacity: {
    type: Number,
    required: true,
    min: 0
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Warehouse', schema);
