const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, enum: ['low-stock', 'limited-stock', 'order', 'supply-request', 'transfer', 'activity', 'system'], required: true },
  title: { type: String, required: true, trim: true },
  message: { type: String, required: true, trim: true },
  relatedType: { type: String, default: '' },
  relatedId: { type: mongoose.Schema.Types.ObjectId, default: null },
  dedupeKey: { type: String, required: true },
  readAt: Date
}, { timestamps: true });

schema.index({ user: 1, dedupeKey: 1 }, { unique: true });
schema.index({ user: 1, readAt: 1, createdAt: -1 });
module.exports = mongoose.model('Notification', schema);
