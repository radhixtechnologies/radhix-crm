const mongoose = require('mongoose');

const subscriptionPaymentSchema = new mongoose.Schema({
  company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
  planSlug: { type: String, required: true },
  billingCycle: { type: String, enum: ['monthly', 'yearly'], required: true },
  originalAmountPaise: { type: Number, default: 0 },
  discountAmountPaise: { type: Number, default: 0 },
  couponCode: { type: String, default: '', uppercase: true, trim: true },
  amountPaise: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, uppercase: true },
  orderId: { type: String, required: true, unique: true },
  paymentId: { type: String, unique: true, sparse: true },
  status: { type: String, enum: ['created', 'processing', 'paid'], default: 'created', index: true },
  paidAt: { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('SubscriptionPayment', subscriptionPaymentSchema);
