const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  referenceNumber: { type: String, required: true, unique: true, trim: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  sourceWarehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  destinationWarehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  quantity: { type: Number, required: true, min: 1 },
  note: { type: String, default: '' },
  status: { type: String, enum: ['Pending', 'In Transit', 'Completed', 'Cancelled'], default: 'Pending' },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  batchAllocations: [{
    batchNumber: String,
    expiryDate: Date,
    quantity: { type: Number, min: 1 }
  }],
  dispatchedAt: Date,
  completedAt: Date
}, { timestamps: true });

schema.index({ sourceWarehouse: 1, destinationWarehouse: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model('StockTransfer', schema);
