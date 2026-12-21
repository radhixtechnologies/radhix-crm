const mongoose = require('mongoose');

const salesTargetSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    month: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
      index: true,
    },
    revenueTarget: { type: Number, default: 0, min: 0 },
    dealsTarget: { type: Number, default: 0, min: 0 },
    leadsTarget: { type: Number, default: 0, min: 0 },
    callsTarget: { type: Number, default: 0, min: 0 },
    commissionPercent: { type: Number, default: 5, min: 0, max: 100 },
    bonusAmount: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: '', trim: true, maxlength: 500 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

salesTargetSchema.index({ company: 1, user: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('SalesTarget', salesTargetSchema);
