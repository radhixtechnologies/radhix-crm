const Invoice = require('../../models/Invoice');
const Company = require('../../models/Company');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { getRoleSlug } = require('../../middlewares/auth');
const { sendEmail } = require('../../utils/emailService');
const { emitTenantEvent } = require('../../utils/realtimeHub');

const isManagerOrAdmin = (user) => {
  const role = getRoleSlug(user);
  return ['super_admin', 'admin', 'accountant'].includes(role) || role?.endsWith('_manager') || role?.endsWith('_admin');
};

const buildUpiLink = ({ upiId, upiName, amount, note, ref }) => {
  if (!upiId) return '';
  const params = new URLSearchParams({
    pa: String(upiId).trim(),
    pn: String(upiName || 'Radhix CRM').trim().slice(0, 60),
    am: Number(amount || 0).toFixed(2),
    cu: 'INR',
    tn: String(note || 'Invoice Payment').trim().slice(0, 50),
  });
  if (ref) params.set('tr', String(ref).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32));
  return `upi://pay?${params.toString()}`;
};

const classifyStage = (dueDate, daysBeforeDue = 3, overdueFollowUpDays = 3) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);

  if (diffDays === 0) return { stage: 'due_today', daysOffset: 0, label: 'Due Today' };
  if (diffDays > 0 && diffDays <= daysBeforeDue) return { stage: 'upcoming', daysOffset: diffDays, label: `Due in ${diffDays}d` };
  if (diffDays < 0) {
    const overdue = Math.abs(diffDays);
    if (overdue <= overdueFollowUpDays) return { stage: 'overdue_early', daysOffset: -overdue, label: `${overdue}d Overdue` };
    if (overdue <= 15) return { stage: 'overdue_mid', daysOffset: -overdue, label: `${overdue}d Overdue` };
    return { stage: 'overdue_critical', daysOffset: -overdue, label: `${overdue}d Critical` };
  }
  return { stage: 'future', daysOffset: diffDays, label: `Due in ${diffDays}d` };
};

const buildWhatsappRecoveryText = ({ invoice, balance, clientName, companyName, upiId, upiLink, stageLabel }) => {
  const lines = [
    `Namaste ${clientName || 'Sir/Madam'},`,
    '',
    `Friendly reminder from *${companyName}* regarding Invoice *${invoice.invoiceNumber}* (${stageLabel}).`,
    `Balance Due: *₹${Math.round(balance).toLocaleString('en-IN')}*`,
    `Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}`,
  ];
  if (upiId) {
    lines.push('', `UPI ID: *${upiId}*`);
    if (upiLink) lines.push(`Quick Pay Link: ${upiLink}`);
  }
  lines.push('', 'Payment ke baad please screenshot share karein. Dhanyavaad!');
  return lines.join('\n');
};

exports.getRecoveryQueue = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId
      ? await Company.findById(companyId).select('name upiId upiName paymentRecoverySettings bankDetails').lean()
      : null;

    const settings = company?.paymentRecoverySettings || {
      autoDripEnabled: false,
      daysBeforeDue: 3,
      overdueFollowUpDays: 3,
    };

    const filter = {
      status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] },
      ...(companyId ? { company: companyId } : {}),
    };

    const invoices = await Invoice.find(filter)
      .populate('client', 'name company email phone')
      .sort({ dueDate: 1 })
      .limit(250)
      .lean();

    const upiId = company?.upiId || '';
    const upiName = company?.upiName || company?.name || 'Radhix CRM';
    const companyName = company?.name || 'Radhix CRM';

    const items = invoices
      .map((inv) => {
        const balance = Math.max(0, Number(inv.total || 0) - Number(inv.amountPaid || 0));
        if (balance <= 0.5) return null;
        const meta = classifyStage(inv.dueDate, settings.daysBeforeDue || 3, settings.overdueFollowUpDays || 3);
        const upiLink = buildUpiLink({
          upiId,
          upiName,
          amount: balance,
          note: `Inv ${inv.invoiceNumber}`,
          ref: inv.invoiceNumber,
        });
        const clientName = inv.client?.company || inv.client?.name || inv.billedTo?.name || 'Client';
        const clientPhone = (inv.client?.phone || '').replace(/\D/g, '');
        const whatsappMessage = buildWhatsappRecoveryText({
          invoice: inv,
          balance,
          clientName,
          companyName,
          upiId,
          upiLink,
          stageLabel: meta.label,
        });
        const whatsappUrl = clientPhone
          ? `https://wa.me/${clientPhone.length === 10 ? `91${clientPhone}` : clientPhone}?text=${encodeURIComponent(whatsappMessage)}`
          : `https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`;

        return {
          _id: inv._id,
          invoiceNumber: inv.invoiceNumber,
          clientName,
          clientEmail: inv.client?.email || '',
          clientPhone: inv.client?.phone || '',
          total: Number(inv.total || 0),
          amountPaid: Number(inv.amountPaid || 0),
          balance,
          dueDate: inv.dueDate,
          status: inv.status,
          stage: meta.stage,
          stageLabel: meta.label,
          daysOffset: meta.daysOffset,
          upiLink,
          whatsappUrl,
          whatsappMessage,
          reminderCount: inv.reminderCount || 0,
          lastReminderSentAt: inv.lastReminderSentAt || null,
          lastReminderStage: inv.lastReminderStage || '',
        };
      })
      .filter(Boolean);

    const summary = {
      totalReceivable: Math.round(items.reduce((s, x) => s + x.balance, 0)),
      upcomingAmount: Math.round(items.filter((x) => x.stage === 'upcoming').reduce((s, x) => s + x.balance, 0)),
      dueTodayAmount: Math.round(items.filter((x) => x.stage === 'due_today').reduce((s, x) => s + x.balance, 0)),
      overdueAmount: Math.round(items.filter((x) => x.stage.startsWith('overdue')).reduce((s, x) => s + x.balance, 0)),
      overdueCount: items.filter((x) => x.stage.startsWith('overdue')).length,
      totalCount: items.length,
    };

    res.json({
      success: true,
      items,
      summary,
      config: {
        upiId,
        upiName,
        companyName,
        paymentRecoverySettings: settings,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateRecoverySettings = async (req, res) => {
  try {
    if (!isManagerOrAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Admin or accountant access required' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company workspace required' });
    }

    const { upiId, upiName, autoDripEnabled, daysBeforeDue, overdueFollowUpDays } = req.body || {};
    const update = {};
    if (upiId !== undefined) update.upiId = String(upiId || '').trim().slice(0, 120);
    if (upiName !== undefined) update.upiName = String(upiName || '').trim().slice(0, 120);
    if (autoDripEnabled !== undefined) update['paymentRecoverySettings.autoDripEnabled'] = Boolean(autoDripEnabled);
    if (daysBeforeDue !== undefined) update['paymentRecoverySettings.daysBeforeDue'] = Math.min(14, Math.max(1, Number(daysBeforeDue) || 3));
    if (overdueFollowUpDays !== undefined) update['paymentRecoverySettings.overdueFollowUpDays'] = Math.min(30, Math.max(1, Number(overdueFollowUpDays) || 3));

    const company = await Company.findByIdAndUpdate(companyId, { $set: update }, { new: true })
      .select('upiId upiName paymentRecoverySettings')
      .lean();

    res.json({ success: true, config: company });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.sendRecoveryReminder = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const invoice = await Invoice.findOne({
      _id: req.params.invoiceId,
      ...(companyId ? { company: companyId } : {}),
    }).populate('client', 'name company email phone');

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const company = companyId
      ? await Company.findById(companyId).select('name upiId upiName').lean()
      : null;

    const balance = Math.max(0, Number(invoice.total || 0) - Number(invoice.amountPaid || 0));
    const clientEmail = invoice.client?.email || '';
    const channel = req.body?.channel === 'whatsapp_logged' ? 'whatsapp_logged' : 'email';
    const meta = classifyStage(invoice.dueDate);
    const upiLink = buildUpiLink({
      upiId: company?.upiId,
      upiName: company?.upiName || company?.name,
      amount: balance,
      note: `Inv ${invoice.invoiceNumber}`,
      ref: invoice.invoiceNumber,
    });

    if (channel === 'email') {
      if (!clientEmail) {
        return res.status(400).json({ success: false, message: 'Client email is missing for this invoice' });
      }
      const clientName = invoice.client?.company || invoice.client?.name || invoice.billedTo?.name || 'Valued Client';
      const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;">
          <h2 style="margin:0 0 8px;color:#0f172a;">Payment Reminder — ${invoice.invoiceNumber}</h2>
          <p style="color:#475569;font-size:14px;">Namaste ${clientName},</p>
          <p style="color:#475569;font-size:14px;">This is a gentle reminder from <strong>${company?.name || 'Radhix CRM'}</strong> that the following invoice balance is <strong>${meta.label}</strong>:</p>
          <div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:16px;margin:16px 0;">
            <div><strong>Invoice:</strong> ${invoice.invoiceNumber}</div>
            <div><strong>Balance Due:</strong> <span style="color:#dc2626;font-size:18px;font-weight:700;">₹${Math.round(balance).toLocaleString('en-IN')}</span></div>
            <div><strong>Due Date:</strong> ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}</div>
            ${company?.upiId ? `<div style="margin-top:8px;"><strong>UPI ID:</strong> ${company.upiId}</div>` : ''}
          </div>
          ${upiLink ? `<a href="${upiLink}" style="display:inline-block;padding:10px 18px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Pay via UPI App</a>` : ''}
        </div>
      `;
      await sendEmail({
        to: clientEmail,
        subject: `Payment Reminder: Invoice ${invoice.invoiceNumber} (${meta.label})`,
        html,
      });
    }

    invoice.reminderCount = (invoice.reminderCount || 0) + 1;
    invoice.lastReminderSentAt = new Date();
    invoice.lastReminderStage = meta.stage;
    await invoice.save();

    emitTenantEvent(companyId, 'payment.reminder', {
      title: `Reminder sent for ${invoice.invoiceNumber}`,
      subtitle: `₹${Math.round(balance).toLocaleString('en-IN')} via ${channel === 'email' ? 'Email' : 'WhatsApp'}`,
      actionUrl: '/finance/payment-recovery',
    });

    res.json({ success: true, invoice: { _id: invoice._id, reminderCount: invoice.reminderCount, lastReminderSentAt: invoice.lastReminderSentAt } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
