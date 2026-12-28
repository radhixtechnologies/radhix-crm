const mongoose = require('mongoose');

const subTenantSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 140 },
    contactEmail: { type: String, default: '', trim: true, lowercase: true },
    linkedCompany: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    planLabel: { type: String, default: 'Starter', trim: true },
    seatsAllocated: { type: Number, default: 5, min: 1 },
    monthlyBilling: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['active', 'trial', 'suspended'], default: 'trial' },
    notes: { type: String, default: '', maxlength: 400 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const resellerAccountSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true, index: true },
    agencyName: { type: String, required: true, trim: true, maxlength: 160 },
    brandColor: { type: String, default: '#4f46e5', trim: true },
    customDomain: { type: String, default: '', trim: true, lowercase: true },
    seatPool: { type: Number, default: 50, min: 5 },
    marginPercent: { type: Number, default: 20, min: 0, max: 80 },
    subTenants: { type: [subTenantSchema], default: [] },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ResellerAccount', resellerAccountSchema);
