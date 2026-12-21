const mongoose = require('mongoose');

const partnerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    company: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    tier: { type: String, enum: ['silver', 'gold', 'platinum', 'reseller'], default: 'silver' },
    commissionRate: { type: Number, default: 10, min: 0, max: 80 },
    status: { type: String, enum: ['active', 'paused', 'inactive'], default: 'active' },
    totalReferrals: { type: Number, default: 0 },
    totalRevenueGenerated: { type: Number, default: 0 },
    commissionEarned: { type: Number, default: 0 },
    commissionPaid: { type: Number, default: 0 },
    payouts: [
      {
        amount: { type: Number, required: true },
        reference: { type: String, default: '' },
        method: { type: String, default: 'bank_transfer' },
        notes: { type: String, default: '' },
        paidAt: { type: Date, default: Date.now },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      },
    ],
    notes: { type: String, default: '' },
    tenantCompany: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Partner', partnerSchema);
