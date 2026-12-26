const mongoose = require('mongoose');

const vendorSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    gstin: { type: String, default: '', trim: true, uppercase: true },
    pan: { type: String, default: '', trim: true, uppercase: true },
    email: { type: String, default: '', trim: true, lowercase: true },
    phone: { type: String, default: '', trim: true },
    category: { type: String, default: 'Services', trim: true },
    defaultTdsSection: { type: String, default: '194C', trim: true },
    defaultTdsRate: { type: Number, min: 0, max: 30, default: 2 },
    bankAccount: { type: String, default: '', trim: true },
    ifsc: { type: String, default: '', trim: true, uppercase: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Vendor', vendorSchema);
