const mongoose = require('mongoose');

const freelancerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: { sparse: true, unique: true },
    },
    tenantCompany: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      default: '',
      trim: true,
    },
    city: {
      type: String,
      default: '',
      trim: true,
    },
    skills: {
      type: [String],
      default: [],
    },
    referralCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      index: { sparse: true, unique: true },
    },
    status: {
      type: String,
      enum: ['pending_kyc', 'active', 'paused', 'blocked'],
      default: 'pending_kyc',
    },
    commissionModel: {
      type: String,
      enum: ['per_qualified', 'percentage', 'fixed_retainer'],
      default: 'per_qualified',
    },
    commissionRate: {
      type: Number,
      default: 100,
      min: 0,
    },
    maskContacts: {
      type: Boolean,
      default: true,
    },
    bankDetails: {
      bankName: { type: String, default: '', trim: true },
      accountHolder: { type: String, default: '', trim: true },
      accountNumber: { type: String, default: '', trim: true },
      ifscCode: { type: String, default: '', trim: true },
      upiId: { type: String, default: '', trim: true },
    },
    kycStatus: {
      type: String,
      enum: ['pending', 'verified', 'rejected'],
      default: 'pending',
    },
    kycRemarks: {
      type: String,
      default: '',
    },
    ndaContract: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Contract',
      default: null,
    },
    documents: [
      {
        name: { type: String, required: true },
        url: { type: String, required: true },
        category: {
          type: String,
          enum: ['aadhaar', 'pan', 'bank_proof', 'photo', 'invoice', 'work_proof', 'agreement', 'other'],
          default: 'other',
        },
        status: {
          type: String,
          enum: ['pending', 'verified', 'rejected'],
          default: 'pending',
        },
        remarks: { type: String, default: '' },
        size: { type: Number, default: 0 },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    commissionEarned: {
      type: Number,
      default: 0,
    },
    commissionPaid: {
      type: Number,
      default: 0,
    },
    payouts: [
      {
        amount: { type: Number, required: true },
        method: { type: String, default: 'upi' },
        reference: { type: String, default: '' },
        notes: { type: String, default: '' },
        paidAt: { type: Date, default: Date.now },
        addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      },
    ],
    notes: {
      type: String,
      default: '',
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

module.exports = mongoose.model('Freelancer', freelancerSchema);
