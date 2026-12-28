const mongoose = require('mongoose');

const rfqQuoteSchema = new mongoose.Schema({
  vendorName: { type: String, required: true, trim: true },
  vendorEmail: { type: String, default: '', trim: true },
  vendorPhone: { type: String, default: '', trim: true },
  unitPrice: { type: Number, required: true, min: 0 },
  taxRate: { type: Number, default: 18, min: 0, max: 50 },
  deliveryDays: { type: Number, default: 7, min: 0 },
  terms: { type: String, default: '', trim: true },
  totalAmount: { type: Number, default: 0 },
  submittedAt: { type: Date, default: Date.now },
});

const rfqRequestSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    rfqNumber: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    itemName: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 1 },
    neededBy: { type: Date, default: null },
    status: { type: String, enum: ['open', 'awarded', 'cancelled'], default: 'open', index: true },
    quotes: [rfqQuoteSchema],
    awardedQuoteId: { type: mongoose.Schema.Types.ObjectId, default: null },
    awardedVendorName: { type: String, default: '' },
    convertedPurchaseOrder: { type: mongoose.Schema.Types.ObjectId, ref: 'PurchaseOrder', default: null },
    publicToken: { type: String, unique: true, sparse: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('RfqRequest', rfqRequestSchema);
