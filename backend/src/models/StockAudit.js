const mongoose = require('mongoose');

const lineSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  systemQuantity: { type: Number, required: true, min: 0 },
  countedQuantity: { type: Number, min: 0 },
  note: { type: String, trim: true, default: '' }
}, { _id: false });

const schema = new mongoose.Schema({
  auditNumber: { type: String, required: true, unique: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  countedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['Counting', 'Submitted', 'Approved'], default: 'Counting' },
  lines: { type: [lineSchema], default: [] },
  submittedAt: Date,
  approvedAt: Date,
  notes: { type: String, trim: true, default: '' }
}, { timestamps: true });
schema.index({ warehouse: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model('StockAudit', schema);
