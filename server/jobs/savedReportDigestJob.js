const SavedReport = require('../models/SavedReport');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const Employee = require('../models/Employee');
const { sendEmail } = require('../utils/emailService');

const escapeHtml = (value) =>
  String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const MODULE_MODELS = {
  leads: { Model: Lead, field: 'tenantCompany', base: { isDeleted: { $ne: true } } },
  deals: { Model: Deal, field: 'tenantCompany', base: { isDeleted: { $ne: true } } },
  invoices: { Model: Invoice, field: 'company', base: {} },
  expenses: { Model: Expense, field: 'company', base: {} },
  employees: { Model: Employee, field: 'company', base: {} },
};

const shouldRunToday = (schedule, now = new Date()) => {
  if (schedule === 'daily') return true;
  if (schedule === 'weekly') return now.getDay() === 1; // Monday
  if (schedule === 'monthly') return now.getDate() === 1;
  return false;
};

const runSavedReportDigestJob = async (now = new Date()) => {
  const reports = await SavedReport.find({
    schedule: { $in: ['daily', 'weekly', 'monthly'] },
    'recipientEmails.0': { $exists: true },
  }).limit(100).lean();

  let sent = 0;
  for (const report of reports) {
    if (!shouldRunToday(report.schedule, now)) continue;
    const cfg = MODULE_MODELS[report.module];
    if (!cfg) continue;

    try {
      const filter = { ...cfg.base, ...(report.company ? { [cfg.field]: report.company } : {}) };
      const rows = await cfg.Model.find(filter)
        .select((report.columns || []).join(' '))
        .sort({ createdAt: -1 })
        .limit(25)
        .lean();

      const cols = report.columns || [];
      const headerHtml = cols.map((c) => `<th style="border:1px solid #e2e8f0;padding:6px 8px;background:#f8fafc;text-align:left;">${escapeHtml(c)}</th>`).join('');
      const bodyHtml = rows
        .map((r) => `<tr>${cols.map((c) => `<td style="border:1px solid #e2e8f0;padding:6px 8px;">${escapeHtml(r[c])}</td>`).join('')}</tr>`)
        .join('');

      const html = `
        <div style="font-family:system-ui,sans-serif;color:#0f172a;">
          <h2 style="margin:0 0 6px;">${escapeHtml(report.name)}</h2>
          <p style="margin:0 0 12px;color:#475569;font-size:13px;">Scheduled ${escapeHtml(report.schedule)} digest · Top ${rows.length} rows (${escapeHtml(report.module.toUpperCase())})</p>
          <table style="border-collapse:collapse;font-size:12px;width:100%;">
            <thead><tr>${headerHtml}</tr></thead>
            <tbody>${bodyHtml || `<tr><td colspan="${cols.length || 1}" style="padding:10px;text-align:center;">No records found</td></tr>`}</tbody>
          </table>
        </div>`;

      for (const recipient of report.recipientEmails || []) {
        await sendEmail({
          companyId: report.company || undefined,
          to: recipient,
          subject: `[Digest] ${report.name}`,
          html,
        });
      }
      sent += 1;
    } catch (err) {
      console.error('[SavedReportDigest] Failed for report', report?._id, err.message);
    }
  }
  return { sent };
};

runSavedReportDigestJob.shouldRunToday = shouldRunToday;
runSavedReportDigestJob.escapeHtml = escapeHtml;

module.exports = runSavedReportDigestJob;
