const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
  invoice: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', default: null },
  relatedDeal: { type: mongoose.Schema.Types.ObjectId, ref: 'Deal', default: null, index: true },
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
  amount: { type: Number, required: true, min: 0 },
  method: { type: String, default: 'bank_transfer' },
  reference: { type: String, default: '' },
  notes: { type: String, default: '' },
  paidAt: { type: Date, default: Date.now },
  refundedAmount: { type: Number, default: 0, min: 0 },
  refundedAt: { type: Date, default: null },
  refundReason: { type: String, default: '' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: ['completed', 'refunded'], default: 'completed' },
}, { timestamps: true });

paymentSchema.index({ company: 1, paidAt: -1 });

module.exports = mongoose.model('Payment', paymentSchema);