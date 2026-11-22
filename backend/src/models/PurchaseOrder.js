const mongoose = require('mongoose');

const lineSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  receivedQuantity: { type: Number, default: 0, min: 0 },
  unitPrice: { type: Number, default: 0, min: 0 },
  lineTotal: { type: Number, default: 0, min: 0 }
}, { _id: false });

const receivingItemSchema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  quantity: { type: Number, required: true, min: 1 },
  batchNumber: { type: String, trim: true, default: '' },
  expiryDate: Date
}, { _id: false });

const receivingHistorySchema = new mongoose.Schema({
  receivedAt: { type: Date, default: Date.now },
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: { type: String, trim: true, default: '' },
  items: [receivingItemSchema]
}, { _id: false });

const purchaseOrderSchema = new mongoose.Schema({
  poNumber: { type: String, required: true, unique: true, trim: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  destinationWarehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: {
    type: String,
    enum: ['Draft', 'Submitted', 'Approved', 'Rejected', 'PartiallyReceived', 'Completed', 'Cancelled'],
    default: 'Submitted'
  },
  lines: { type: [lineSchema], validate: v => Array.isArray(v) && v.length > 0 },
  subtotal: { type: Number, default: 0, min: 0 },
  tax: { type: Number, default: 0, min: 0 },
  total: { type: Number, default: 0, min: 0 },
  expectedDeliveryDate: Date,
  notes: { type: String, trim: true, default: '' },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  approvedAt: Date,
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  rejectedAt: Date,
  rejectionReason: { type: String, trim: true, default: '' },
  receivingHistory: { type: [receivingHistorySchema], default: [] }
}, { timestamps: true });

purchaseOrderSchema.index({ supplier: 1, createdAt: -1 });
purchaseOrderSchema.index({ destinationWarehouse: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
