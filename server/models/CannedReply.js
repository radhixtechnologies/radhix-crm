const mongoose = require('mongoose');

const cannedReplySchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    shortcut: { type: String, default: '', trim: true, lowercase: true },
    channel: { type: String, enum: ['all', 'whatsapp', 'email', 'ticket'], default: 'all' },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CannedReply', cannedReplySchema);
