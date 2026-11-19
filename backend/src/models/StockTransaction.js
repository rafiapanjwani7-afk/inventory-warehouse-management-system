const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  transactionType: { type: String, enum: ['stock-in', 'stock-out'], required: true },
  quantity: { type: Number, required: true, min: 1 },
  note: { type: String, default: '' },
  batchReference: { type: String, trim: true, default: '' },
  batchAllocations: [{
    batchNumber: String,
    expiryDate: Date,
    quantity: Number
  }],
  relatedSupplyRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'SupplyRequest' },
  performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: Date, default: Date.now }
}, { timestamps: true });
schema.index({ warehouse: 1, product: 1, date: -1 });
module.exports = mongoose.model('StockTransaction', schema);
