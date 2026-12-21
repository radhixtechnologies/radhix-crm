const mongoose = require('mongoose');

const geoPointSchema = new mongoose.Schema(
  {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracy: { type: Number, default: null },
    address: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false }
);

const fieldVisitSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: 'Lead', default: null },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    prospectName: { type: String, required: true, trim: true, maxlength: 160 },
    prospectPhone: { type: String, default: '', trim: true, maxlength: 40 },
    purpose: {
      type: String,
      enum: ['sales_pitch', 'demo', 'site_visit', 'follow_up', 'payment_collection', 'onboarding', 'service', 'other'],
      default: 'sales_pitch',
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'cancelled'],
      default: 'active',
      index: true,
    },
    checkInAt: { type: Date, default: Date.now, index: true },
    checkOutAt: { type: Date, default: null },
    durationMinutes: { type: Number, default: 0, min: 0 },
    checkInLocation: { type: geoPointSchema, default: () => ({}) },
    checkOutLocation: { type: geoPointSchema, default: () => ({}) },
    distanceKm: { type: Number, default: 0, min: 0 },
    outcome: {
      type: String,
      enum: ['interested', 'proposal_requested', 'follow_up_needed', 'converted', 'payment_collected', 'not_interested', 'rescheduled', ''],
      default: '',
    },
    notes: { type: String, default: '', trim: true, maxlength: 2000 },
    isDemoData: { type: Boolean, default: false, index: true },
    nextFollowUpDate: { type: Date, default: null },
  },
  { timestamps: true }
);

fieldVisitSchema.index({ company: 1, checkInAt: -1 });
fieldVisitSchema.index({ company: 1, user: 1, checkInAt: -1 });

module.exports = mongoose.model('FieldVisit', fieldVisitSchema);
