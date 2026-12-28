const mongoose = require('mongoose');

const creditNoteSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    noteNumber: { type: String, required: true, trim: true },
    noteType: { type: String, enum: ['credit', 'debit'], default: 'credit' },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    clientName: { type: String, required: true, trim: true },
    originalInvoiceNumber: { type: String, default: '', trim: true },
    issueDate: { type: Date, default: Date.now },
    reason: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, default: 18, min: 0, max: 100 },
    gstAmount: { type: Number, default: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['draft', 'issued', 'applied', 'cancelled'], default: 'issued' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CreditNote', creditNoteSchema);
