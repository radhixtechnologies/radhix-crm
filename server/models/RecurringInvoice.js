const mongoose = require('mongoose');

const recurringInvoiceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    clientName: { type: String, required: true, trim: true },
    clientEmail: { type: String, default: '', trim: true },
    frequency: { type: String, enum: ['monthly', 'quarterly', 'yearly'], default: 'monthly' },
    amount: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 18, min: 0, max: 100 },
    nextRunDate: { type: Date, required: true },
    lastGeneratedAt: { type: Date, default: null },
    generatedCount: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'paused', 'completed'], default: 'active' },
    notes: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RecurringInvoice', recurringInvoiceSchema);
