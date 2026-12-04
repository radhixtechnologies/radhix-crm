const mongoose = require('mongoose');

const expenseSchema = new mongoose.Schema({
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    default: null,
    index: true,
  },
  relatedDeal: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Deal',
    default: null,
    index: true,
  },
  expenseType: {
    type: String,
    enum: ['office', 'deal', 'operational'],
    index: true,
  },
  title: {
    type: String,
    required: true,
  },
  category: {
    type: String,
    enum: [
      'office-rent',
      'electricity-utilities',
      'salary-wages',
      'pantry-tea',
      'stationery-supplies',
      'maintenance-repairs',
      'vendor-payout',
      'taxes-compliance',
      'hosting',
      'domain',
      'travel',
      'tools',
      'training',
      'hardware',
      'internet',
      'server',
      'marketing',
      'office',
      'other'
    ],
    required: true,
  },
  vendor: {
    type: String,
    required: true,
  },
  paymentMethod: {
    type: String,
    enum: ['UPI', 'Bank Transfer', 'Credit Card', 'Cash', 'Cheque', 'Petty Cash'],
    default: 'Bank Transfer',
  },
  reference: {
    type: String,
    default: '',
  },
  isRecurring: {
    type: Boolean,
    default: false,
  },
  recurringFrequency: {
    type: String,
    enum: ['none', 'monthly', 'quarterly', 'yearly'],
    default: 'none',
  },
  recurringAnchorDate: {
    type: Date,
    default: null,
  },
  recurringSequence: {
    type: Number,
    default: 0,
  },
  nextRecurringDate: {
    type: Date,
    default: null,
    index: true,
  },
  recurringSource: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Expense',
  },
  recurringPeriod: {
    type: String,
  },
  amount: {
    type: Number,
    required: true,
  },
  taxRate: {
    type: Number,
    default: 0,
  },
  tax: {
    type: Number,
    default: 0,
  },
  total: {
    type: Number,
    default: 0,
  },
  date: {
    type: Date,
    required: true,
    default: Date.now,
  },
  description: {
    type: String,
    default: '',
  },
  receipt: {
    name: String,
    url: String,
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  paidBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Employee',
  },
  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'paid', 'rejected'],
    default: 'pending',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

expenseSchema.index({ status: 1 });
expenseSchema.index({ date: 1 });
expenseSchema.index({ category: 1 });
expenseSchema.index({ createdBy: 1 });
expenseSchema.index({ status: 1, date: 1 });
expenseSchema.index({ company: 1, status: 1, date: -1 });
expenseSchema.index(
  { recurringSource: 1, recurringPeriod: 1 },
  { unique: true, sparse: true }
);

// Calculate tax and total before saving
expenseSchema.pre('save', function(next) {
  if (this.isModified('amount') || this.isModified('taxRate') || this.isNew) {
    const amount = Number(this.amount) || 0;
    const taxRate = Number(this.taxRate) || 0;
    // Calculate tax amount from percentage
    this.tax = (amount * taxRate) / 100;
    // Calculate total
    this.total = amount + this.tax;
  }
  next();
});

module.exports = mongoose.model('Expense', expenseSchema);

