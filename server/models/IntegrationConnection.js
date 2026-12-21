const mongoose = require('mongoose');

const integrationConnectionSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    provider: { type: String, required: true, trim: true, lowercase: true, index: true },
    enabled: { type: Boolean, default: false },
    config: { type: mongoose.Schema.Types.Mixed, default: {} },
    secretsEncrypted: { type: String, default: '', select: false },
    configuredSecretKeys: { type: [String], default: [] },
    inboundSecretHash: { type: String, default: '', select: false },
    inboundSecretPrefix: { type: String, default: '' },
    lastTestedAt: { type: Date, default: null },
    lastTestStatus: { type: String, enum: ['never', 'ok', 'error'], default: 'never' },
    lastTestMessage: { type: String, default: '', maxlength: 300 },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

integrationConnectionSchema.index({ company: 1, provider: 1 }, { unique: true });

module.exports = mongoose.model('IntegrationConnection', integrationConnectionSchema);
