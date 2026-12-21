const mongoose = require('mongoose');

const posItemSchema = new mongoose.Schema(
  {
    sourceType: {
      type: String,
      enum: ['retail', 'restaurant', 'salon', 'inventory', 'custom'],
      default: 'custom',
    },
    sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    sku: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, default: 0, min: 0, max: 28 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const posOrderSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    receiptNumber: { type: String, required: true, trim: true },
    businessMode: {
      type: String,
      enum: ['retail', 'restaurant', 'salon', 'clinic', 'general'],
      default: 'retail',
    },
    tableOrRoom: { type: String, default: '', trim: true, maxlength: 40 },
    customerName: { type: String, default: 'Walk-in Customer', trim: true, maxlength: 140 },
    customerPhone: { type: String, default: '', trim: true, maxlength: 40 },
    items: { type: [posItemSchema], default: [] },
    subtotal: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    grandTotal: { type: Number, required: true, min: 0 },
    paymentMode: {
      type: String,
      enum: ['cash', 'upi', 'card', 'split', 'credit'],
      default: 'upi',
    },
    cashTendered: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['paid', 'kot_sent', 'void'],
      default: 'paid',
      index: true,
    },
    notes: { type: String, default: '', trim: true, maxlength: 400 },
    cashier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

posOrderSchema.index({ company: 1, receiptNumber: 1 }, { unique: true });
posOrderSchema.index({ company: 1, createdAt: -1 });

module.exports = mongoose.model('PosOrder', posOrderSchema);
