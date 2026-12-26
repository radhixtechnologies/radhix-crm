const mongoose = require('mongoose');
const crypto = require('crypto');

const surveySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    token: {
      type: String,
      required: true,
      unique: true,
      default: () => crypto.randomBytes(12).toString('hex'),
    },
    type: { type: String, enum: ['nps', 'csat'], default: 'nps' },
    client: { type: mongoose.Schema.Types.ObjectId, ref: 'Client', default: null },
    ticket: { type: mongoose.Schema.Types.ObjectId, ref: 'Ticket', default: null },
    recipientName: { type: String, required: true, trim: true },
    recipientEmail: { type: String, default: '', trim: true, lowercase: true },
    recipientPhone: { type: String, default: '', trim: true },
    title: { type: String, default: 'How was your experience with us?', trim: true },
    score: { type: Number, min: 0, max: 10, default: null },
    comment: { type: String, default: '', trim: true, maxlength: 2000 },
    status: { type: String, enum: ['pending', 'submitted'], default: 'pending', index: true },
    submittedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Survey', surveySchema);
