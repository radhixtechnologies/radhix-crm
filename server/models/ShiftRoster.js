const mongoose = require('mongoose');

const shiftRosterSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true },
    startTime: { type: String, default: '09:30' },
    endTime: { type: String, default: '18:30' },
    graceMinutes: { type: Number, default: 15, min: 0, max: 120 },
    halfDayHours: { type: Number, default: 4.5, min: 1, max: 12 },
    weekOffDays: { type: [String], default: () => ['Sunday'] },
    overtimeMultiplier: { type: Number, default: 1.5, min: 1, max: 4 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ShiftRoster', shiftRosterSchema);
