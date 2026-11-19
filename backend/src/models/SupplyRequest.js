const mongoose = require('mongoose');

const proposedProductSchema = new mongoose.Schema({
  name: { type: String, trim: true, maxlength: 120 },
  description: { type: String, trim: true, maxlength: 2000, default: '' },
  category: { type: String, trim: true, maxlength: 80 }
}, { _id: false });

const dispatchSchema = new mongoose.Schema({
  date: Date,
  quantity: { type: Number, min: 1 },
  carrier: { type: String, trim: true, maxlength: 120 },
  trackingNumber: { type: String, trim: true, maxlength: 120 },
  batchNumber: { type: String, trim: true, maxlength: 100, default: '' },
  expiryDate: Date,
  notes: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const receiptSchema = new mongoose.Schema({
  quantity: { type: Number, min: 1 },
  receivedAt: Date,
  receivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  notes: { type: String, trim: true, maxlength: 1000, default: '' }
}, { _id: false });

const schema = new mongoose.Schema({
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  proposedProduct: proposedProductSchema,
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  quantity: { type: Number, required: true, min: 1 },
  unitPrice: { type: Number, min: 0 },
  expectedDeliveryDate: Date,
  notes: { type: String, trim: true, maxlength: 1000, default: '' },
  batchNumber: { type: String, trim: true, maxlength: 100 },
  expiryDate: Date,
  status: {
    type: String,
    enum: ['Pending', 'Approved', 'Rejected', 'In Transit', 'Received', 'Completed', 'Cancelled'],
    default: 'Pending'
  },
  workflowVersion: Number,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  adminRemarks: { type: String, trim: true, maxlength: 2000, default: '' },
  dispatch: dispatchSchema,
  receipt: receiptSchema,
  cancelledAt: Date,
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancelReason: { type: String, trim: true, maxlength: 1000, default: '' }
}, { timestamps: true });

schema.index({ supplier: 1, createdAt: -1 });
schema.index({ warehouse: 1, status: 1, createdAt: -1 });
module.exports = mongoose.model('SupplyRequest', schema);
