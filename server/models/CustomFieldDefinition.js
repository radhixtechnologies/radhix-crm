const mongoose = require('mongoose');

const customFieldDefinitionSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    entityType: { type: String, enum: ['lead', 'deal', 'client', 'ticket'], required: true, index: true },
    key: { type: String, required: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    fieldType: { type: String, enum: ['text', 'number', 'date', 'select', 'checkbox'], default: 'text' },
    options: [{ type: String, trim: true }],
    placeholder: { type: String, default: '', trim: true },
    required: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

customFieldDefinitionSchema.index({ company: 1, entityType: 1, key: 1 }, { unique: true });

module.exports = mongoose.model('CustomFieldDefinition', customFieldDefinitionSchema);
