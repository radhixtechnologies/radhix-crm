const mongoose = require('mongoose');
const FeatureFlag = require('../models/FeatureFlag');
const PlatformBroadcast = require('../models/PlatformBroadcast');
const Company = require('../models/Company');
const { getTenantCompanyId } = require('../utils/tenantHelper');

const evaluateFlagForTenant = (flag, companyId, planSlug = '') => {
  const override = companyId
    ? (flag.tenantOverrides || []).find((o) => String(o.company) === String(companyId))
    : null;
  if (override) return Boolean(override.enabled);
  if (flag.enabledGlobally) return true;
  if (Array.isArray(flag.allowedPlans) && flag.allowedPlans.length > 0 && planSlug) {
    return flag.allowedPlans.includes(String(planSlug).toLowerCase());
  }
  return false;
};

exports.evaluateFlagForTenant = evaluateFlagForTenant;

// Safe tenant-facing active state
exports.getActiveState = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId ? await Company.findById(companyId).select('subscription.planSlug').lean() : null;
    const planSlug = company?.subscription?.planSlug || '';
    const now = new Date();

    const [flags, broadcasts] = await Promise.all([
      FeatureFlag.find({}).select('key label enabledGlobally allowedPlans tenantOverrides').lean(),
      PlatformBroadcast.find({
        isActive: true,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      }).sort({ createdAt: -1 }).limit(10).lean(),
    ]);

    const evaluatedFlags = {};
    for (const f of flags) {
      evaluatedFlags[f.key] = evaluateFlagForTenant(f, companyId, planSlug);
    }

    res.json({ success: true, data: { flags: evaluatedFlags, broadcasts } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.listFlags = async (req, res) => {
  try {
    const flags = await FeatureFlag.find({}).sort({ key: 1 }).lean();
    res.json({ success: true, data: flags });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createFlag = async (req, res) => {
  try {
    const { key, label, description = '', enabledGlobally = false, allowedPlans = [] } = req.body || {};
    const cleanKey = String(key || '').trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
    if (!cleanKey || !label) {
      return res.status(400).json({ success: false, message: 'Flag key and label are required.' });
    }
    const flag = await FeatureFlag.create({
      key: cleanKey,
      label: String(label).trim(),
      description: String(description).trim(),
      enabledGlobally: Boolean(enabledGlobally),
      allowedPlans: Array.isArray(allowedPlans) ? allowedPlans.map((p) => String(p).trim().toLowerCase()).filter(Boolean) : [],
      updatedBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Feature flag "${flag.key}" created!`, data: flag });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateFlag = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid flag id.' });
    const updates = { updatedBy: req.user._id };
    if (req.body?.enabledGlobally !== undefined) updates.enabledGlobally = Boolean(req.body.enabledGlobally);
    if (req.body?.label !== undefined) updates.label = String(req.body.label).trim();
    if (req.body?.description !== undefined) updates.description = String(req.body.description).trim();
    if (Array.isArray(req.body?.allowedPlans)) {
      updates.allowedPlans = req.body.allowedPlans.map((p) => String(p).trim().toLowerCase()).filter(Boolean);
    }
    const updated = await FeatureFlag.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Feature flag not found.' });
    res.json({ success: true, message: `Flag "${updated.key}" updated.`, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteFlag = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid flag id.' });
    const deleted = await FeatureFlag.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Feature flag not found.' });
    res.json({ success: true, message: 'Feature flag deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.listBroadcasts = async (req, res) => {
  try {
    const broadcasts = await PlatformBroadcast.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: broadcasts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createBroadcast = async (req, res) => {
  try {
    const { title, message, severity = 'info', ctaLabel = '', ctaUrl = '', expiresAt = null } = req.body || {};
    if (!title || !message) {
      return res.status(400).json({ success: false, message: 'Broadcast title and message are required.' });
    }
    const doc = await PlatformBroadcast.create({
      title: String(title).trim(),
      message: String(message).trim(),
      severity: ['info', 'success', 'warning', 'urgent'].includes(severity) ? severity : 'info',
      ctaLabel: String(ctaLabel).trim(),
      ctaUrl: String(ctaUrl).trim(),
      expiresAt: expiresAt ? new Date(expiresAt) : null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Broadcast "${doc.title}" published!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.toggleBroadcast = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const doc = await PlatformBroadcast.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Broadcast not found.' });
    doc.isActive = !doc.isActive;
    await doc.save();
    res.json({ success: true, message: `Broadcast ${doc.isActive ? 'activated' : 'paused'}.`, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteBroadcast = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const deleted = await PlatformBroadcast.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'Broadcast not found.' });
    res.json({ success: true, message: 'Broadcast deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
