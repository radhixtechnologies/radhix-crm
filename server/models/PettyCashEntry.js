const mongoose = require('mongoose');

const pettyCashEntrySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    entryType: {
      type: String,
      enum: ['advance', 'expense', 'replenish', 'settlement'],
      required: true,
      default: 'expense',
    },
    staffName: { type: String, required: true, trim: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    category: { type: String, default: 'General', trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    entryDate: { type: Date, default: Date.now },
    receiptRef: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    status: { type: String, enum: ['open', 'settled'], default: 'open', index: true },
    settledAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PettyCashEntry', pettyCashEntrySchema);
