const mongoose = require('mongoose');

const featureFlagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    enabledGlobally: { type: Boolean, default: false },
    allowedPlans: [{ type: String, trim: true, lowercase: true }],
    tenantOverrides: [
      {
        company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
        enabled: { type: Boolean, default: true },
      },
    ],
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FeatureFlag', featureFlagSchema);
