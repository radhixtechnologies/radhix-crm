const mongoose = require('mongoose');

const medicineSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    dosage: { type: String, default: '1-0-1', trim: true },
    timing: { type: String, default: 'After food', trim: true },
    duration: { type: String, default: '5 days', trim: true },
  },
  { _id: false }
);

const clinicTokenSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    tokenNumber: { type: Number, required: true },
    tokenDate: { type: String, required: true, index: true }, // YYYY-MM-DD
    patient: { type: mongoose.Schema.Types.ObjectId, ref: 'HealthcarePatient', default: null },
    patientName: { type: String, required: true, trim: true, maxlength: 160 },
    patientPhone: { type: String, default: '', trim: true, maxlength: 40 },
    patientAge: { type: String, default: '', trim: true, maxlength: 16 },
    patientGender: { type: String, default: '', trim: true, maxlength: 20 },
    doctorName: { type: String, default: 'General Physician', trim: true, maxlength: 120 },
    department: { type: String, default: 'OPD', trim: true, maxlength: 80 },
    status: {
      type: String,
      enum: ['waiting', 'serving', 'completed', 'skipped'],
      default: 'waiting',
      index: true,
    },
    feeAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    vitals: {
      bp: { type: String, default: '' },
      pulse: { type: String, default: '' },
      temp: { type: String, default: '' },
      weight: { type: String, default: '' },
    },
    prescription: {
      chiefComplaint: { type: String, default: '' },
      diagnosis: { type: String, default: '' },
      medicines: { type: [medicineSchema], default: [] },
      labTests: { type: [String], default: [] },
      advice: { type: String, default: '' },
      followUpDate: { type: Date, default: null },
      issuedAt: { type: Date, default: null },
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

clinicTokenSchema.index({ company: 1, tokenDate: 1, tokenNumber: 1 }, { unique: true });

module.exports = mongoose.model('ClinicToken', clinicTokenSchema);
