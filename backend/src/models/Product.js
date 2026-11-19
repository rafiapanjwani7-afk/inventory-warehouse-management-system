const mongoose = require('mongoose');
const productSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  sku: { type: String, required: true, unique: true, trim: true },
  category: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  lowStockLimit: { type: Number, required: true, min: 0, default: 5 },
  trackExpiry: { type: Boolean, default: false },
  imageUrl: { type: String, trim: true },
  imageFileId: { type: String, trim: true },
  supplier: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
productSchema.index({ name: 'text', sku: 'text', category: 1 });
module.exports = mongoose.model('Product', productSchema);
