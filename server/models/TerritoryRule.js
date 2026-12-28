const mongoose = require('mongoose');

const territoryRuleSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    region: { type: String, required: true, trim: true },
    state: { type: String, default: '', trim: true },
    pincodePrefix: { type: String, required: true, trim: true },
    branchName: { type: String, default: '', trim: true },
    assigneeName: { type: String, required: true, trim: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('TerritoryRule', territoryRuleSchema);
