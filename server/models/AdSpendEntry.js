const mongoose = require('mongoose');

const adSpendEntrySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    platform: { type: String, enum: ['meta', 'google', 'linkedin', 'youtube', 'other'], default: 'meta' },
    campaignName: { type: String, required: true, trim: true, maxlength: 160 },
    month: { type: String, required: true, trim: true }, // YYYY-MM
    spendAmount: { type: Number, required: true, min: 0 },
    impressions: { type: Number, default: 0, min: 0 },
    clicks: { type: Number, default: 0, min: 0 },
    sourceKey: { type: String, default: 'meta', trim: true, lowercase: true },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('AdSpendEntry', adSpendEntrySchema);
