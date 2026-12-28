const mongoose = require('mongoose');
const ApprovalRule = require('../models/ApprovalRule');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

exports.listRules = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    res.json({ success: true, data: await ApprovalRule.find(query).sort({ createdAt: -1 }).lean() });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRule = async (req, res) => {
  try {
    const { name, entityType, minAmount = 0, levels } = req.body || {};
    if (!name || !Array.isArray(levels) || levels.length === 0) {
      return res.status(400).json({ success: false, message: 'Rule name and at least one approval level are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await ApprovalRule.create({
      company: companyId || null,
      name: String(name).trim(),
      entityType: ['expense', 'purchase_order', 'discount', 'leave', 'payout'].includes(entityType) ? entityType : 'expense',
      minAmount: Math.max(0, Number(minAmount) || 0),
      levels: levels.map((l, idx) => ({
        order: idx + 1,
        roleSlug: String(l.roleSlug || 'admin').trim(),
        label: String(l.label || `Level ${idx + 1}`).trim(),
      })),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Approval chain "${doc.name}" created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRule = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await ApprovalRule.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Rule not found' });
    res.json({ success: true, message: 'Approval rule deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
