const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Task = require('../models/Task');
const Contract = require('../models/Contract');
const Partner = require('../models/Partner');
const Freelancer = require('../models/Freelancer');
const { applyTenantScope } = require('../utils/tenantHelper');
const { getRoleSlug } = require('../middlewares/auth');
const logActivity = require('../utils/activityLogger');

const isAdminOrSuper = (user) => ['super_admin', 'admin'].includes(getRoleSlug(user));

const ENTITY_CONFIG = {
  lead: { Model: Lead, scopeType: 'lead', labelField: 'name', subField: 'phone', module: 'sales' },
  deal: { Model: Deal, scopeType: 'deal', labelField: 'title', subField: 'stage', module: 'sales' },
  task: { Model: Task, scopeType: 'task', labelField: 'title', subField: 'priority', module: 'hrm' },
  contract: { Model: Contract, scopeType: 'contract', labelField: 'title', subField: 'contractNumber', module: 'sales' },
  partner: { Model: Partner, scopeType: 'partner', labelField: 'name', subField: 'code', module: 'sales' },
  freelancer: { Model: Freelancer, scopeType: 'freelancer', labelField: 'name', subField: 'email', module: 'sales' },
};

const safeItemsForType = async (type, cfg, user, searchRx) => {
  const baseQuery = { isDeleted: true };
  if (searchRx) {
    baseQuery.$or = [
      { [cfg.labelField]: searchRx },
      ...(cfg.subField ? [{ [cfg.subField]: searchRx }] : []),
      ...(type === 'deal' ? [{ name: searchRx }] : []),
    ];
  }
  const scoped = await applyTenantScope(baseQuery, user, cfg.scopeType);
  const docs = await cfg.Model.find(scoped)
    .sort({ deletedAt: -1, updatedAt: -1 })
    .limit(50)
    .lean();

  return docs.map((doc) => ({
    _id: doc._id,
    type,
    module: cfg.module,
    title: doc[cfg.labelField] || doc.name || 'Untitled',
    subtitle: doc[cfg.subField] || '',
    deletedAt: doc.deletedAt || doc.updatedAt || doc.createdAt,
  }));
};

exports.listDeletedItems = async (req, res) => {
  try {
    const requestedType = String(req.query.type || 'all').toLowerCase();
    const search = String(req.query.search || '').trim();
    const searchRx = search ? new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') : null;

    const types = requestedType !== 'all' && ENTITY_CONFIG[requestedType]
      ? [requestedType]
      : Object.keys(ENTITY_CONFIG);

    const results = await Promise.all(
      types.map((t) => safeItemsForType(t, ENTITY_CONFIG[t], req.user, searchRx).catch(() => []))
    );

    const items = results
      .flat()
      .sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());

    const counts = Object.keys(ENTITY_CONFIG).reduce((acc, k) => {
      acc[k] = items.filter((i) => i.type === k).length;
      return acc;
    }, {});

    res.json({ success: true, data: items, total: items.length, counts });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.restoreItem = async (req, res) => {
  try {
    const type = String(req.params.type || '').toLowerCase();
    const { id } = req.params;
    const cfg = ENTITY_CONFIG[type];
    if (!cfg) return res.status(400).json({ success: false, message: 'Unsupported record type' });
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid record id' });

    const scoped = await applyTenantScope({ _id: id, isDeleted: true }, req.user, cfg.scopeType);
    const updated = await cfg.Model.findOneAndUpdate(
      scoped,
      { $set: { isDeleted: false, deletedAt: null, deletedBy: null } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Deleted record not found' });

    await logActivity(req.user._id, 'restore', cfg.module, type, updated._id, {
      title: updated[cfg.labelField] || updated.name || '',
    }, req.ip).catch(() => {});

    res.json({
      success: true,
      message: `${type.charAt(0).toUpperCase() + type.slice(1)} restored successfully.`,
      data: updated,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.permanentlyDeleteItem = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only administrators can permanently delete records.' });
    }
    const type = String(req.params.type || '').toLowerCase();
    const { id } = req.params;
    const cfg = ENTITY_CONFIG[type];
    if (!cfg) return res.status(400).json({ success: false, message: 'Unsupported record type' });
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid record id' });

    const scoped = await applyTenantScope({ _id: id, isDeleted: true }, req.user, cfg.scopeType);
    const deleted = await cfg.Model.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Deleted record not found' });

    await logActivity(req.user._id, 'permanent_delete', cfg.module, type, deleted._id, {
      title: deleted[cfg.labelField] || deleted.name || '',
    }, req.ip).catch(() => {});

    res.json({
      success: true,
      message: `${type.charAt(0).toUpperCase() + type.slice(1)} permanently deleted.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports.ENTITY_CONFIG = ENTITY_CONFIG;
