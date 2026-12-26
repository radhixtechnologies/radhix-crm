const mongoose = require('mongoose');

const commissionRuleSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    appliesTo: { type: String, enum: ['sales', 'freelancer', 'all'], default: 'sales' },
    triggerOn: { type: String, enum: ['deal_won', 'invoice_paid'], default: 'deal_won' },
    ratePercent: { type: Number, required: true, min: 0, max: 100 },
    minAmount: { type: Number, default: 0, min: 0 },
    flatBonus: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CommissionRule', commissionRuleSchema);
