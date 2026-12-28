const mongoose = require('mongoose');

const dripSequenceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    triggerStage: {
      type: String,
      enum: ['new', 'contacted', 'follow_up', 'qualified', 'proposal', 'lost'],
      default: 'new',
    },
    isActive: { type: Boolean, default: true },
    steps: [
      {
        dayOffset: { type: Number, default: 1, min: 0, max: 365 },
        channel: { type: String, enum: ['whatsapp', 'email', 'call_task'], default: 'whatsapp' },
        subject: { type: String, default: '' },
        message: { type: String, required: true },
      },
    ],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DripSequence', dripSequenceSchema);
