
const mongoose = require('mongoose');

const isValidWholeNumber = value =>
  Number.isSafeInteger(value) && value >= 0;

const schema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Product',
    required: true
  },

  warehouse: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Warehouse',
    required: true
  },

  batchNumber: {
    type: String,
    required: true,
    trim: true
  },

  // Historical expired batches are allowed to remain in the database.
  // New receiving expiry validation is handled in batchService.js.
  expiryDate: {
    type: Date,
    required: true
  },

  quantity: {
    type: Number,
    required: true,
    min: 0,
    validate: {
      validator: isValidWholeNumber,
      message: 'Batch quantity must be a non-negative whole number'
    }
  },

  receivedQuantity: {
    type: Number,
    required: true,
    min: 1,
    default: function () {
      return this.quantity;
    },
    validate: {
      validator: value => Number.isSafeInteger(value) && value >= 1,
      message: 'Received quantity must be a positive whole number'
    }
  },

  availableQuantity: {
    type: Number,
    required: true,
    min: 0,
    default: function () {
      return this.quantity;
    },
    validate: {
      validator: isValidWholeNumber,
      message: 'Available quantity must be a non-negative whole number'
    }
  },

  note: {
    type: String,
    trim: true,
    default: ''
  },

  receivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },

  receivedAt: {
    type: Date,
    default: Date.now
  },

  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, { timestamps: true });

// A batch number must be unique for each product and warehouse.
schema.index(
  { product: 1, warehouse: 1, batchNumber: 1 },
  { unique: true }
);

// Helps FEFO batch queries.
schema.index({
  product: 1,
  warehouse: 1,
  expiryDate: 1
});

module.exports = mongoose.model('InventoryBatch', schema);
