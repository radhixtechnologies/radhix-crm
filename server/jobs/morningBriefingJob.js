const Company = require('../models/Company');
const { buildMorningBriefingData } = require('../controllers/sales/salesTargetController');
const { sendEmail } = require('../utils/emailService');

module.exports = async function runMorningBriefingJob() {
  const companies = await Company.find({
    'briefingSettings.enabled': true,
  }).select('_id name email briefingSettings').lean();

  if (!companies.length) return;

  for (const company of companies) {
    try {
      const recipients = company.briefingSettings?.recipientEmails?.length
        ? company.briefingSettings.recipientEmails
        : [company.email].filter(Boolean);
      if (!recipients.length) continue;

      const briefing = await buildMorningBriefingData(company._id);
      const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;background:#f8fafc;border-radius:12px;">
          <h2 style="margin:0 0 6px;color:#0f172a;">${briefing.companyName} — Daily Morning Briefing</h2>
          <p style="margin:0 0 14px;color:#64748b;font-size:13px;">${briefing.dateLabel}</p>
          <pre style="white-space:pre-wrap;font-family:Inter,Arial,sans-serif;background:#fff;padding:14px;border-radius:8px;border:1px solid #e2e8f0;font-size:13px;">${briefing.whatsappText}</pre>
        </div>
      `;

      await Promise.all(
        recipients.map((to) =>
          sendEmail({
            to,
            subject: `${briefing.companyName} — Morning Briefing (${briefing.dateLabel})`,
            html,
          }).catch(() => null)
        )
      );

      await Company.findByIdAndUpdate(company._id, {
        $set: { 'briefingSettings.lastSentAt': new Date() },
      });
    } catch (err) {
      console.error('[Morning Briefing Job] Failed for company', company._id, err.message);
    }
  }
};
