const mongoose = require('mongoose');

const assetAuditSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    asset: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
    assetCode: { type: String, required: true, trim: true },
    assetName: { type: String, required: true, trim: true },
    condition: { type: String, enum: ['verified', 'damaged', 'missing', 'under_repair'], default: 'verified' },
    location: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    auditedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    auditedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AssetAudit', assetAuditSchema);
