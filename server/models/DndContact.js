const mongoose = require('mongoose');

const dndContactSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    phone: { type: String, required: true, trim: true },
    channel: { type: String, enum: ['all', 'call', 'whatsapp', 'sms'], default: 'all' },
    reason: { type: String, default: 'Customer requested opt-out', trim: true },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

dndContactSchema.index({ company: 1, phone: 1 });
module.exports = mongoose.model('DndContact', dndContactSchema);
