const mongoose = require('mongoose');

const approvalRuleSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    entityType: { type: String, enum: ['expense', 'purchase_order', 'discount', 'leave', 'payout'], default: 'expense' },
    minAmount: { type: Number, default: 0, min: 0 },
    levels: [
      {
        order: { type: Number, required: true },
        roleSlug: { type: String, required: true },
        label: { type: String, required: true },
      },
    ],
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ApprovalRule', approvalRuleSchema);
