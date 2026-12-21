const Company = require('../models/Company');
const Invoice = require('../models/Invoice');
const { sendEmail } = require('../utils/emailService');

module.exports = async function runPaymentRecoveryJob() {
  const companies = await Company.find({ 'paymentRecoverySettings.autoDripEnabled': true })
    .select('_id name upiId upiName paymentRecoverySettings')
    .lean();

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (const company of companies) {
    try {
      const daysBefore = company.paymentRecoverySettings?.daysBeforeDue || 3;
      const cooldownMs = Math.max(1, company.paymentRecoverySettings?.overdueFollowUpDays || 3) * 86400000;
      const invoices = await Invoice.find({
        company: company._id,
        status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] },
      }).populate('client', 'name companyName email').limit(100);

      for (const inv of invoices) {
        const balance = Math.max(0, Number(inv.total || 0) - Number(inv.amountPaid || 0));
        if (balance <= 1 || !inv.client?.email) continue;
        const due = new Date(inv.dueDate);
        due.setHours(0, 0, 0, 0);
        const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
        if (diffDays > daysBefore) continue;
        if (inv.lastReminderSentAt && Date.now() - new Date(inv.lastReminderSentAt).getTime() < cooldownMs) continue;

        const label = diffDays === 0 ? 'Due Today' : diffDays > 0 ? `Due in ${diffDays} days` : `${Math.abs(diffDays)} days Overdue`;
        await sendEmail({
          to: inv.client.email,
          subject: `Payment Reminder: ${inv.invoiceNumber} (${label})`,
          html: `<p>Namaste ${inv.client.companyName || inv.client.name || 'Client'},</p><p>Invoice <strong>${inv.invoiceNumber}</strong> balance of <strong>₹${Math.round(balance).toLocaleString('en-IN')}</strong> is <strong>${label}</strong>.</p>${company.upiId ? `<p>UPI ID: <strong>${company.upiId}</strong></p>` : ''}<p>Regards,<br/>${company.name}</p>`,
        }).catch(() => null);

        inv.reminderCount = (inv.reminderCount || 0) + 1;
        inv.lastReminderSentAt = new Date();
        inv.lastReminderStage = diffDays < 0 ? 'overdue_auto' : 'upcoming_auto';
        await inv.save();
      }

      await Company.findByIdAndUpdate(company._id, {
        $set: { 'paymentRecoverySettings.lastRunAt': new Date() },
      });
    } catch (err) {
      console.error('[Payment Recovery Job] Failed for company', company._id, err.message);
    }
  }
};
