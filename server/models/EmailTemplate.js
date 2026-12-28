const mongoose = require('mongoose');

const blockSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['heading', 'paragraph', 'button', 'divider'], default: 'paragraph' },
    text: { type: String, default: '', maxlength: 2000 },
    label: { type: String, default: '', maxlength: 120 },
    url: { type: String, default: '', maxlength: 500 },
  },
  { _id: false }
);

const emailTemplateSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140 },
    category: {
      type: String,
      enum: ['welcome', 'followup', 'proposal', 'renewal', 'newsletter', 'custom'],
      default: 'custom',
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    blocks: { type: [blockSchema], default: [] },
    html: { type: String, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

emailTemplateSchema.index({ company: 1, name: 1 });

module.exports = mongoose.model('EmailTemplate', emailTemplateSchema);
