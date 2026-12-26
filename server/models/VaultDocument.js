const mongoose = require('mongoose');

const vaultDocumentSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    category: {
      type: String,
      enum: ['gst', 'msme', 'fssai', 'nda', 'agreement', 'license', 'insurance', 'other'],
      default: 'license',
    },
    docNumber: { type: String, default: '', trim: true },
    issuer: { type: String, default: '', trim: true },
    expiryDate: { type: Date, required: true, index: true },
    reminderDaysBefore: { type: Number, default: 30, min: 1, max: 180 },
    fileUrl: { type: String, default: '', trim: true },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('VaultDocument', vaultDocumentSchema);
