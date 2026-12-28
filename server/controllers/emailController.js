const Email = require('../models/Email');
const Contact = require('../models/Contact');
const Lead = require('../models/Lead');
const { sendEmail: sendSmtpEmail } = require('../utils/emailService');
const {
  applyTenantScope,
  getTenantCompanyId,
  resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const base = (res, e) => res.status(500).json({ success: false, message: e.message });

exports.getAllEmails = async (req, res) => {
  try {
    const query = {};
    if (req.query.status) query.status = req.query.status;
    if (req.query.campaign) query.campaign = req.query.campaign;
    if (req.query.search && String(req.query.search).trim()) {
      const rx = escapeRegex(String(req.query.search).trim());
      query.$or = [
        { subject: { $regex: rx, $options: 'i' } },
        { fromName: { $regex: rx, $options: 'i' } },
        { fromEmail: { $regex: rx, $options: 'i' } },
      ];
    }
    const scoped = await applyTenantScope(query, req.user, 'default');
    const emails = await Email.find(scoped)
      .populate('campaign', 'name status')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: { emails } });
  } catch (e) {
    base(res, e);
  }
};

exports.getEmailById = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const data = await Email.findOne(scoped).populate('campaign', 'name status');
    if (!data) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true, data });
  } catch (e) {
    base(res, e);
  }
};

exports.createEmail = async (req, res) => {
  try {
    const { assigneeIds } = await resolveOwnAssigneeIds(req.user);
    const companyId = await getTenantCompanyId(req.user);
    const ownerId = req.body.owner || (assigneeIds.length ? assigneeIds[0] : null);
    const created = await Email.create({
      ...req.body,
      owner: ownerId,
      company: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.updateEmail = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = { ...req.body };
    delete updates.company;
    const data = await Email.findOneAndUpdate(scoped, updates, { new: true, runValidators: true });
    if (!data) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true, data });
  } catch (e) {
    base(res, e);
  }
};

exports.deleteEmail = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await Email.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true });
  } catch (e) {
    base(res, e);
  }
};

exports.scheduleEmail = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const allowed = {};
    for (const key of ['subject', 'body', 'htmlContent', 'plainTextContent', 'scheduledAt', 'customEmails', 'contacts', 'leads']) {
      if (req.body?.[key] !== undefined) allowed[key] = req.body[key];
    }
    const data = await Email.findOneAndUpdate(scoped, { $set: { ...allowed, status: 'scheduled' } }, { new: true });
    if (!data) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true, data });
  } catch (e) {
    base(res, e);
  }
};

exports.sendEmail = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const emailDoc = await Email.findOne(scoped);
    if (!emailDoc) return res.status(404).json({ success: false, message: 'Email not found' });

    const recipientSet = new Set((emailDoc.customEmails || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
    if (Array.isArray(emailDoc.contacts) && emailDoc.contacts.length) {
      const contactScope = await applyTenantScope({ _id: { $in: emailDoc.contacts } }, req.user, 'contact');
      const contacts = await Contact.find(contactScope).select('email').lean();
      contacts.forEach((c) => { if (c.email) recipientSet.add(String(c.email).trim().toLowerCase()); });
    }
    if (Array.isArray(emailDoc.leads) && emailDoc.leads.length) {
      const leadScope = await applyTenantScope({ _id: { $in: emailDoc.leads } }, req.user, 'lead');
      const leads = await Lead.find(leadScope).select('email').lean();
      leads.forEach((l) => { if (l.email) recipientSet.add(String(l.email).trim().toLowerCase()); });
    }

    const recipients = Array.from(recipientSet).filter((e) => e.includes('@'));
    if (recipients.length === 0) {
      return res.status(400).json({ success: false, message: 'Add at least one valid recipient email before sending.' });
    }

    let sentCount = 0;
    let failedCount = 0;
    let lastError = '';
    for (const to of recipients) {
      try {
        await sendSmtpEmail({
          to,
          subject: emailDoc.subject || 'Message from Radhix CRM',
          html: emailDoc.htmlContent || emailDoc.body || emailDoc.plainTextContent || '',
          text: emailDoc.plainTextContent || emailDoc.body || '',
        });
        sentCount += 1;
      } catch (err) {
        failedCount += 1;
        lastError = err.message;
      }
    }

    if (sentCount === 0) {
      return res.status(502).json({
        success: false,
        message: lastError || 'SMTP failed to send email. Verify EMAIL_HOST/USER/PASS in server settings.',
      });
    }

    emailDoc.status = 'sent';
    emailDoc.sentDate = new Date();
    emailDoc.metrics = {
      ...(emailDoc.metrics || {}),
      totalRecipients: recipients.length,
      sent: sentCount,
      delivered: sentCount,
      bounced: failedCount,
    };
    await emailDoc.save();
    res.json({
      success: true,
      data: emailDoc,
      message: failedCount > 0 ? `Sent to ${sentCount} recipients (${failedCount} failed).` : `Email sent to ${sentCount} recipient${sentCount === 1 ? '' : 's'}.`,
    });
  } catch (e) {
    base(res, e);
  }
};

exports.sendTestEmail = async (req, res) => {
  try {
    const testEmail = String(req.body?.testEmail || '').trim();
    if (!testEmail || !testEmail.includes('@')) {
      return res.status(400).json({ success: false, message: 'Enter a valid test recipient email.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const emailDoc = await Email.findOne(scoped).select('_id subject htmlContent plainTextContent body');
    if (!emailDoc) return res.status(404).json({ success: false, message: 'Email not found' });

    await sendSmtpEmail({
      to: testEmail,
      subject: `[TEST] ${emailDoc.subject || 'Campaign Preview'}`,
      html: emailDoc.htmlContent || emailDoc.body || emailDoc.plainTextContent || '<p>Test email from Radhix CRM.</p>',
      text: emailDoc.plainTextContent || emailDoc.body || 'Test email from Radhix CRM.',
    });
    res.json({ success: true, message: `Test email sent to ${testEmail}`, recipient: testEmail });
  } catch (e) {
    res.status(502).json({ success: false, message: e.message || 'SMTP test send failed. Check server SMTP configuration.' });
  }
};

exports.getEmailAnalytics = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const data = await Email.findOne(scoped).select('metrics openRate clickRate bounceRate');
    if (!data) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true, data });
  } catch (e) {
    base(res, e);
  }
};