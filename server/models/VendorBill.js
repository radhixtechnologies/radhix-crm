const mongoose = require('mongoose');

const vendorBillSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    vendor: { type: mongoose.Schema.Types.ObjectId, ref: 'Vendor', default: null },
    vendorName: { type: String, required: true, trim: true },
    billNumber: { type: String, required: true, trim: true },
    billDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true },
    baseAmount: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, default: 0, min: 0 },
    tdsSection: { type: String, default: '194C', trim: true },
    tdsRate: { type: Number, default: 0, min: 0, max: 30 },
    tdsAmount: { type: Number, default: 0, min: 0 },
    netPayable: { type: Number, required: true, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['unpaid', 'partial', 'paid'], default: 'unpaid', index: true },
    notes: { type: String, default: '', trim: true },
    paidAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('VendorBill', vendorBillSchema);
