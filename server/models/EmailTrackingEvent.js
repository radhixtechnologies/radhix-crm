const mongoose = require('mongoose');

const emailTrackingEventSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    email: { type: mongoose.Schema.Types.ObjectId, ref: 'Email', required: true, index: true },
    type: { type: String, enum: ['open', 'click'], required: true, index: true },
    recipientKey: { type: String, default: '', maxlength: 120 },
    targetUrl: { type: String, default: '', maxlength: 1000 },
    userAgent: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

emailTrackingEventSchema.index({ email: 1, type: 1, createdAt: -1 });

module.exports = mongoose.model('EmailTrackingEvent', emailTrackingEventSchema);
