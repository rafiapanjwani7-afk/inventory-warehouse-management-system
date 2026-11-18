const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  product: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  warehouse: { type: mongoose.Schema.Types.ObjectId, ref: 'Warehouse', required: true },
  quantity: { type: Number, required: true, min: 0, default: 0 }
}, { timestamps: true });
schema.index({ product: 1, warehouse: 1 }, { unique: true });
module.exports = mongoose.model('Stock', schema);
