const mongoose = require('mongoose');

const referralCodeSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true, unique: true, trim: true, uppercase: true },
    commissionRate: { type: Number, default: 15, min: 0, max: 50 },
    clicks: { type: Number, default: 0 },
    signups: { type: Number, default: 0 },
    convertedCount: { type: Number, default: 0 },
    earningsTotal: { type: Number, default: 0 },
    payoutsClaimed: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ReferralCode', referralCodeSchema);
