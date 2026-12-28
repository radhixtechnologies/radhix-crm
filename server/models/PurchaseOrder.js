const mongoose = require('mongoose');

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: { type: String, required: true, trim: true },
    vendorName: { type: String, required: true, trim: true },
    vendorEmail: { type: String, default: '', trim: true },
    vendorPhone: { type: String, default: '', trim: true },
    vendorGstin: { type: String, default: '', trim: true },
    orderDate: { type: Date, default: Date.now },
    expectedDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ['draft', 'sent', 'approved', 'received', 'cancelled'],
      default: 'draft',
    },
    items: [
      {
        name: { type: String, required: true },
        quantity: { type: Number, default: 1, min: 0 },
        rate: { type: Number, default: 0, min: 0 },
        taxRate: { type: Number, default: 0, min: 0 },
        amount: { type: Number, default: 0 },
      },
    ],
    subtotal: { type: Number, default: 0 },
    taxTotal: { type: Number, default: 0 },
    total: { type: Number, default: 0 },
    notes: { type: String, default: '' },
    convertedExpenseId: { type: mongoose.Schema.Types.ObjectId, ref: 'Expense', default: null },
    publicToken: { type: String, unique: true, sparse: true },
    vendorStatus: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'dispatched'],
      default: 'pending',
    },
    vendorNote: { type: String, default: '', maxlength: 500 },
    vendorRespondedAt: { type: Date, default: null },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);
