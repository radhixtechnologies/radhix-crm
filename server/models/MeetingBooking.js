const mongoose = require('mongoose');

const meetingBookingSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    meetingLink: { type: mongoose.Schema.Types.ObjectId, ref: 'MeetingLink', required: true },
    hostUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    guestName: { type: String, required: true, trim: true },
    guestEmail: { type: String, default: '', trim: true },
    guestPhone: { type: String, required: true, trim: true },
    date: { type: String, required: true },
    slotTime: { type: String, required: true },
    notes: { type: String, default: '' },
    status: { type: String, enum: ['scheduled', 'completed', 'cancelled'], default: 'scheduled' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('MeetingBooking', meetingBookingSchema);
