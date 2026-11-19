const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  batchNumber: { type: String, required: true, trim: true },
  expiryDate: { type: Date, required: true },
  quantity: { type: Number, required: true, min: 0 },
  receivedQuantity: { type: Number, required: true, min: 1, default: function() { return this.quantity; } },
  availableQuantity: { type: Number, required: true, min: 0, default: function() { return this.quantity; } },
  note: { type: String, trim: true, default: '' },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  receivedAt: { type: Date, default: Date.now },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });

schema.index({ product: 1, warehouse: 1, batchNumber: 1 }, { unique: true });
schema.index({ expiryDate: 1, warehouse: 1, quantity: 1 });
module.exports = mongoose.model('InventoryBatch', schema);
