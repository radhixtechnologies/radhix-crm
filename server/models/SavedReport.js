const mongoose = require('mongoose');

const savedReportSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null, index: true },
    name: { type: String, required: true, trim: true },
    module: { type: String, enum: ['leads', 'deals', 'invoices', 'expenses', 'employees'], default: 'leads' },
    columns: { type: [String], default: [] },
    schedule: { type: String, enum: ['none', 'daily', 'weekly', 'monthly'], default: 'none' },
    recipientEmails: { type: [String], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SavedReport', savedReportSchema);
