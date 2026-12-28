const mongoose = require('mongoose');
const SavedView = require('../models/SavedView');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

exports.listViews = async (req, res) => {
  try {
    const baseScope = await applyTenantScope({}, req.user, 'default');
    const visibilityClause = { $or: [{ owner: req.user._id }, { isShared: true }] };
    const scope = Object.keys(baseScope).length ? { $and: [baseScope, visibilityClause] } : visibilityClause;
    if (req.query.module && ['leads', 'deals', 'clients', 'invoices', 'tickets'].includes(req.query.module)) {
      scope.module = req.query.module;
    }
    const views = await SavedView.find(scope).sort({ isPinned: -1, createdAt: -1 }).lean();
    res.json({ success: true, data: views });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createView = async (req, res) => {
  try {
    const { module = 'leads', name, filters = {}, isShared = false, isPinned = false } = req.body || {};
    if (!['leads', 'deals', 'clients', 'invoices', 'tickets'].includes(module)) {
      return res.status(400).json({ success: false, message: 'Invalid module.' });
    }
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Saved view name is required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const cleanFilters = filters && typeof filters === 'object' && !Array.isArray(filters) ? filters : {};
    const doc = await SavedView.create({
      company: companyId || null,
      owner: req.user._id,
      module,
      name: String(name).trim(),
      filters: cleanFilters,
      isShared: Boolean(isShared),
      isPinned: Boolean(isPinned),
    });
    res.status(201).json({ success: true, message: `Saved view "${doc.name}" created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.togglePin = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id, owner: req.user._id }, req.user, 'default');
    const doc = await SavedView.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Saved view not found or not owned by you.' });
    doc.isPinned = !doc.isPinned;
    await doc.save();
    res.json({ success: true, message: doc.isPinned ? 'View pinned!' : 'View unpinned.', data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteView = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id, owner: req.user._id }, req.user, 'default');
    const deleted = await SavedView.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Saved view not found or not owned by you.' });
    res.json({ success: true, message: 'Saved view deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
