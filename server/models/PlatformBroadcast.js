const mongoose = require('mongoose');

const platformBroadcastSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    severity: { type: String, enum: ['info', 'success', 'warning', 'urgent'], default: 'info' },
    ctaLabel: { type: String, default: '', trim: true, maxlength: 60 },
    ctaUrl: { type: String, default: '', trim: true, maxlength: 300 },
    isActive: { type: Boolean, default: true, index: true },
    expiresAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PlatformBroadcast', platformBroadcastSchema);
