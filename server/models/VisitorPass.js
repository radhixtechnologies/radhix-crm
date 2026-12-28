const mongoose = require('mongoose');

const visitorPassSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    passNumber: { type: String, required: true, trim: true },
    visitorName: { type: String, required: true, trim: true },
    phone: { type: String, default: '', trim: true },
    companyName: { type: String, default: '', trim: true },
    purpose: { type: String, default: 'Business Meeting', trim: true },
    hostName: { type: String, required: true, trim: true },
    hostUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    badgeCode: { type: String, default: '', trim: true },
    vehicleNumber: { type: String, default: '', trim: true },
    status: { type: String, enum: ['checked_in', 'checked_out'], default: 'checked_in', index: true },
    checkInAt: { type: Date, default: Date.now },
    checkOutAt: { type: Date, default: null },
    notes: { type: String, default: '', trim: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('VisitorPass', visitorPassSchema);
