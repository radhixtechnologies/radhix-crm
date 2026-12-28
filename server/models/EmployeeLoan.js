const mongoose = require('mongoose');

const employeeLoanSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    employeeName: { type: String, required: true, trim: true },
    loanType: {
      type: String,
      enum: ['salary_advance', 'personal_loan', 'travel_advance', 'equipment'],
      default: 'salary_advance',
    },
    principalAmount: { type: Number, required: true, min: 1 },
    remainingBalance: { type: Number, required: true, min: 0 },
    monthlyEmi: { type: Number, required: true, min: 1 },
    paidEmis: { type: Number, default: 0, min: 0 },
    totalEmis: { type: Number, default: 1, min: 1 },
    status: { type: String, enum: ['active', 'closed'], default: 'active', index: true },
    disbursedAt: { type: Date, default: Date.now },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EmployeeLoan', employeeLoanSchema);
