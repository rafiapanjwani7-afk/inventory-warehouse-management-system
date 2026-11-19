const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  action: { type: String, required: true, trim: true },
  module: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  relatedRecordId: { type: mongoose.Schema.Types.ObjectId, default: null },
  ipAddress: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now, immutable: true }
}, { versionKey: false });

schema.index({ createdAt: -1 });
schema.index({ module: 1, createdAt: -1 });
module.exports = mongoose.model('ActivityLog', schema);
