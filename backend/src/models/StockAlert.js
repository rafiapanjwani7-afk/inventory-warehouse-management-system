const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  currentQuantity: { type: Number, required: true, min: 0 },
  minimumQuantity: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['active', 'resolved'], default: 'active' },
  resolvedAt: Date
}, { timestamps: true });

schema.index({ product: 1, warehouse: 1 }, { unique: true, partialFilterExpression: { status: 'active' } });
schema.index({ status: 1, updatedAt: -1 });
module.exports = mongoose.model('StockAlert', schema);
