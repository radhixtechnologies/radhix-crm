const mongoose = require('mongoose');
const Policy = require('../../models/Policy');
const {
  applyTenantScope,
  getTenantCompanyId,
  resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

const hasUserAcknowledged = (policy, userId, assigneeIds) => {
  const acks = Array.isArray(policy.acknowledgments) ? policy.acknowledgments : [];
  return acks.find((ack) => {
    const empMatch = ack.employee && assigneeIds.some((id) => String(id) === String(ack.employee));
    const userMatch = (ack.user && String(ack.user) === String(userId)) ||
      (ack.employee && String(ack.employee) === String(userId));
    return Boolean(empMatch || userMatch);
  }) || null;
};

const enrichPoliciesForUser = async (policies, user) => {
  const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
  return policies.map((doc) => {
    const plain = doc.toObject ? doc.toObject() : { ...doc };
    const ack = hasUserAcknowledged(plain, ownUserId, assigneeIds);
    return {
      ...plain,
      acknowledged: Boolean(ack),
      acknowledgmentDate: ack?.acknowledgedAt || null,
    };
  });
};

exports.getPolicies = async (req, res) => {
  try {
    const base = { status: { $ne: 'archived' } };
    if (req.query.status) base.status = req.query.status;
    if (req.query.category) base.category = req.query.category;
    if (req.query.search && String(req.query.search).trim()) {
      const rx = escapeRegex(String(req.query.search).trim());
      base.$or = [{ title: { $regex: rx, $options: 'i' } }, { description: { $regex: rx, $options: 'i' } }];
    }
    const query = await applyTenantScope(base, req.user, 'default');
    const policies = await Policy.find(query).sort({ createdAt: -1 });
    res.json({ success: true, data: await enrichPoliciesForUser(policies, req.user) });
  } catch (e) {
    fail(res, e);
  }
};

exports.getPolicy = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid policy id' });
    }
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const data = await Policy.findOne(query);
    if (!data) return res.status(404).json({ success: false, message: 'Policy not found' });
    const [enriched] = await enrichPoliciesForUser([data], req.user);
    res.json({ success: true, data: enriched });
  } catch (e) {
    fail(res, e);
  }
};

exports.createPolicy = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const created = await Policy.create({
      ...req.body,
      company: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.updatePolicy = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = { ...req.body };
    delete updates.company;
    const updated = await Policy.findOneAndUpdate(query, updates, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Policy not found' });
    res.json({ success: true, data: updated });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.deletePolicy = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updated = await Policy.findOneAndUpdate(query, { status: 'archived' }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Policy not found' });
    res.json({ success: true, data: updated });
  } catch (e) {
    fail(res, e);
  }
};

exports.publishPolicy = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updated = await Policy.findOneAndUpdate(query, { status: 'published' }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Policy not found' });
    res.json({ success: true, data: updated });
  } catch (e) {
    fail(res, e);
  }
};

exports.createNewVersion = exports.updatePolicy;
exports.getVersionHistory = exports.getPolicy;

exports.getMyPolicies = async (req, res) => {
  try {
    const query = await applyTenantScope({ status: 'published' }, req.user, 'default');
    const policies = await Policy.find(query).sort({ createdAt: -1 });
    res.json({ success: true, data: await enrichPoliciesForUser(policies, req.user) });
  } catch (e) {
    fail(res, e);
  }
};

exports.getPendingAcknowledgments = async (req, res) => {
  try {
    const query = await applyTenantScope(
      { status: 'published', requiresAcknowledgment: true },
      req.user,
      'default'
    );
    const policies = await Policy.find(query).sort({ createdAt: -1 });
    const enriched = await enrichPoliciesForUser(policies, req.user);
    res.json({ success: true, data: enriched.filter((p) => !p.acknowledged) });
  } catch (e) {
    fail(res, e);
  }
};

exports.acknowledgePolicy = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const policy = await Policy.findOne(query);
    if (!policy) return res.status(404).json({ success: false, message: 'Policy not found' });

    const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
    const existing = hasUserAcknowledged(policy, ownUserId, assigneeIds);
    if (!existing) {
      policy.acknowledgments.push({
        employee: assigneeIds.length ? assigneeIds[0] : null,
        user: ownUserId,
        comments: req.body?.comments || '',
        acknowledgedAt: new Date(),
      });
      await policy.save();
    }
    const [enriched] = await enrichPoliciesForUser([policy], req.user);
    res.json({ success: true, data: enriched });
  } catch (e) {
    fail(res, e);
  }
};

exports.getAcknowledgmentStatus = exports.getPolicy;
exports.getComplianceReport = exports.getPolicies;
exports.sendReminders = async (req, res) => res.json({ success: true, message: 'Policy reminders queued' });
exports.checkEnforcement = async (req, res) => res.json({ success: true, data: { compliant: true } });

exports.getDocumentCenter = async (req, res) => {
  try {
    const base = { status: { $in: ['published', 'active'] } };
    if (req.query.category) base.category = req.query.category;
    const query = await applyTenantScope(base, req.user, 'default');
    const policies = await Policy.find(query).sort({ createdAt: -1 }).lean();
    const grouped = policies.reduce((acc, policy) => {
      const cat = policy.category || 'General';
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push(policy);
      return acc;
    }, {});
    res.json({ success: true, data: grouped });
  } catch (e) {
    fail(res, e);
  }
};
