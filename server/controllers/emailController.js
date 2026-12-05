const Email = require('../models/Email');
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
    const ownerId = req.body.owner || (assigneeIds.length ? assigneeIds[0] : null);
    const created = await Email.create({
      ...req.body,
      owner: ownerId,
      company: getTenantCompanyId(req.user) || null,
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
    const data = await Email.findOneAndUpdate(scoped, { ...req.body, status: 'scheduled' }, { new: true });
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

    const totalRecipients =
      (emailDoc.metrics?.totalRecipients || 0) ||
      (emailDoc.customEmails?.length || 0) + (emailDoc.contacts?.length || 0) + (emailDoc.leads?.length || 0);
    emailDoc.status = 'sent';
    emailDoc.sentDate = new Date();
    emailDoc.metrics = {
      ...(emailDoc.metrics || {}),
      totalRecipients,
      sent: Math.max(emailDoc.metrics?.sent || 0, totalRecipients),
      delivered: Math.max(emailDoc.metrics?.delivered || 0, totalRecipients),
    };
    await emailDoc.save();
    res.json({ success: true, data: emailDoc });
  } catch (e) {
    base(res, e);
  }
};

exports.sendTestEmail = async (req, res) => {
  try {
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const emailDoc = await Email.findOne(scoped).select('_id subject');
    if (!emailDoc) return res.status(404).json({ success: false, message: 'Email not found' });
    res.json({ success: true, message: 'Test email queued', recipient: req.body.testEmail });
  } catch (e) {
    base(res, e);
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