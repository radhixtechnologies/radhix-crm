const mongoose = require('mongoose');

const outboundWebhookSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
    events: {
      type: [String],
      default: ['lead.created', 'deal.won', 'invoice.paid'],
    },
    signingSecretEncrypted: { type: String, default: '', select: false },
    secretPrefix: { type: String, default: '' },
    enabled: { type: Boolean, default: true },
    lastTriggeredAt: { type: Date, default: null },
    lastStatusCode: { type: Number, default: null },
    lastError: { type: String, default: '', maxlength: 300 },
    successCount: { type: Number, default: 0 },
    failureCount: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

outboundWebhookSchema.index({ company: 1, enabled: 1 });

module.exports = mongoose.model('OutboundWebhook', outboundWebhookSchema);
