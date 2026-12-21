const mongoose = require('mongoose');

const webhookLogSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    provider: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    direction: {
      type: String,
      enum: ['inbound', 'outbound'],
      default: 'inbound',
    },
    eventType: {
      type: String,
      default: 'event',
      trim: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed', 'ignored'],
      default: 'success',
      index: true,
    },
    statusCode: { type: Number, default: 200 },
    payloadSummary: { type: String, default: '', maxlength: 500 },
    replayPayload: { type: mongoose.Schema.Types.Mixed, default: null },
    errorMessage: { type: String, default: '', maxlength: 500 },
    replayedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

webhookLogSchema.index({ createdAt: -1 });
webhookLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 }); // Auto-clean after 30 days

module.exports = mongoose.model('WebhookLog', webhookLogSchema);
