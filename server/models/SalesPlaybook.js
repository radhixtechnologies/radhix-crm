const mongoose = require('mongoose');

const salesPlaybookSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: ['objection', 'script', 'battlecard', 'pricing_rule'],
      default: 'objection',
    },
    stage: { type: String, default: 'all', trim: true },
    industry: { type: String, default: 'general', trim: true },
    objectionPrompt: { type: String, default: '', trim: true },
    responseScript: { type: String, required: true, trim: true },
    maxDiscountPercent: { type: Number, default: 10, min: 0, max: 100 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SalesPlaybook', salesPlaybookSchema);
