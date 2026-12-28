const mongoose = require('mongoose');

const exportInvoiceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    invoiceNumber: { type: String, required: true, trim: true },
    clientName: { type: String, required: true, trim: true },
    clientCountry: { type: String, default: 'USA', trim: true },
    clientAddress: { type: String, default: '', trim: true },
    currency: { type: String, enum: ['USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD'], default: 'USD' },
    exchangeRate: { type: Number, required: true, min: 0.01 },
    foreignAmount: { type: Number, required: true, min: 0.01 },
    inrEquivalent: { type: Number, required: true, min: 0 },
    supplyType: { type: String, enum: ['lut_zero_rated', 'igst_paid'], default: 'lut_zero_rated' },
    lutNumber: { type: String, default: '', trim: true },
    portCode: { type: String, default: '', trim: true },
    shippingBillNo: { type: String, default: '', trim: true },
    igstAmount: { type: Number, default: 0, min: 0 },
    description: { type: String, default: 'Export of Services / Software', trim: true },
    issueDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['draft', 'sent', 'paid'], default: 'sent' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ExportInvoice', exportInvoiceSchema);
