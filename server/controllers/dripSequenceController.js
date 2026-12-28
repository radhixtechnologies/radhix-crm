const mongoose = require('mongoose');
const DripSequence = require('../models/DripSequence');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

exports.listSequences = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const items = await DripSequence.find(query).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSequence = async (req, res) => {
  try {
    const { name, triggerStage, isActive, steps } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Sequence name is required.' });
    }
    const cleanSteps = (Array.isArray(steps) ? steps : [])
      .filter((s) => s && String(s.message || '').trim())
      .map((s) => ({
        dayOffset: Math.max(0, Number(s.dayOffset) || 0),
        channel: ['whatsapp', 'email', 'call_task'].includes(s.channel) ? s.channel : 'whatsapp',
        subject: String(s.subject || '').trim(),
        message: String(s.message).trim(),
      }))
      .sort((a, b) => a.dayOffset - b.dayOffset);
    if (!cleanSteps.length) {
      return res.status(400).json({ success: false, message: 'Add at least one drip step message.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const created = await DripSequence.create({
      company: companyId || null,
      name: String(name).trim(),
      triggerStage: ['new', 'contacted', 'follow_up', 'qualified', 'proposal', 'lost'].includes(triggerStage) ? triggerStage : 'new',
      isActive: isActive !== false,
      steps: cleanSteps,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Sequence "${created.name}" created!`, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.toggleSequence = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await DripSequence.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Sequence not found' });
    doc.isActive = !doc.isActive;
    await doc.save();
    res.json({ success: true, message: `Sequence ${doc.isActive ? 'activated' : 'paused'}.`, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteSequence = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await DripSequence.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Sequence not found' });
    res.json({ success: true, message: 'Sequence deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
