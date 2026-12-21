const mongoose = require('mongoose');

const contractSchema = new mongoose.Schema(
  {
    contractNumber: {
      type: String,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ['service_agreement', 'nda', 'msa', 'amc', 'retainer', 'other'],
      default: 'service_agreement',
    },
    client: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      default: null,
    },
    deal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Deal',
      default: null,
    },
    tenantCompany: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['draft', 'sent', 'signed', 'declined', 'expired'],
      default: 'draft',
    },
    value: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    billingCycle: {
      type: String,
      enum: ['one_time', 'monthly', 'quarterly', 'yearly'],
      default: 'one_time',
    },
    autoRenew: {
      type: Boolean,
      default: false,
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
      default: null,
    },
    content: {
      type: String,
      default: '',
    },
    customClientName: {
      type: String,
      default: '',
    },
    customClientEmail: {
      type: String,
      default: '',
    },
    publicToken: {
      type: String,
      default: null,
      index: { sparse: true, unique: true },
    },
    clientSignature: {
      signedByName: { type: String, default: '' },
      signedAt: { type: Date, default: null },
      signatureDataUrl: { type: String, default: '' },
      ipAddress: { type: String, default: '' },
      feedback: { type: String, default: '' },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Contract', contractSchema);
