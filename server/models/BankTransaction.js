const mongoose = require('mongoose');

const bankTransactionSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    batchId: { type: String, default: '', index: true },
    txnDate: { type: Date, required: true, default: Date.now },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    reference: { type: String, default: '', trim: true },
    amount: { type: Number, required: true, min: 0 },
    direction: { type: String, enum: ['credit', 'debit'], default: 'credit' },
    status: { type: String, enum: ['unmatched', 'matched', 'ignored'], default: 'unmatched', index: true },
    matchedEntityType: { type: String, enum: ['invoice', 'expense', 'manual', ''], default: '' },
    matchedInvoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
    matchedExpense: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', default: null },
    matchNote: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BankTransaction', bankTransactionSchema);
