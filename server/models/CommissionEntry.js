const mongoose = require('mongoose');

const commissionEntrySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    rule: { type: mongoose.Schema.Types.ObjectId, ref: 'CommissionRule', default: null },
    earnerName: { type: String, required: true, trim: true },
    earnerType: { type: String, enum: ['sales', 'freelancer'], default: 'sales' },
    userRef: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    referenceKey: { type: String, required: true, trim: true },
    referenceLabel: { type: String, required: true, trim: true },
    baseAmount: { type: Number, required: true, min: 0 },
    commissionAmount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['accrued', 'approved', 'paid'], default: 'accrued', index: true },
    paidAt: { type: Date, default: null },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

commissionEntrySchema.index({ company: 1, referenceKey: 1 }, { unique: true });

module.exports = mongoose.model('CommissionEntry', commissionEntrySchema);
