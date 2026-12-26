const mongoose = require('mongoose');

const serviceJobSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    jobNumber: { type: String, required: true, trim: true },
    customerName: { type: String, required: true, trim: true },
    customerPhone: { type: String, default: '', trim: true },
    address: { type: String, default: '', trim: true },
    serviceType: { type: String, default: 'AMC Visit', trim: true },
    technicianName: { type: String, default: '', trim: true },
    scheduledDate: { type: Date, required: true, default: Date.now },
    status: { type: String, enum: ['scheduled', 'in_progress', 'completed', 'cancelled'], default: 'scheduled', index: true },
    checklist: [
      {
        label: { type: String, required: true, trim: true },
        done: { type: Boolean, default: false },
      },
    ],
    completionOtp: { type: String, default: '', select: false },
    otpVerifiedAt: { type: Date, default: null },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ServiceJob', serviceJobSchema);
