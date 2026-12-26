const mongoose = require('mongoose');

const meetingLinkSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    durationMinutes: { type: Number, default: 30, min: 10, max: 240 },
    meetingMode: { type: String, enum: ['google_meet', 'zoom', 'phone', 'office'], default: 'google_meet' },
    meetingUrl: { type: String, default: '' },
    availableSlots: { type: [String], default: ['10:00', '11:30', '14:00', '15:30', '17:00'] },
    isActive: { type: Boolean, default: true },
    bookingsCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MeetingLink', meetingLinkSchema);
