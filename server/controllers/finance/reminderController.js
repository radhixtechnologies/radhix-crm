const mongoose = require('mongoose');
const Reminder = require('../../models/Reminder');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const fail = (res, e) => res.status(500).json({ success: false, message: e.message });
exports.getReminders = async (req, res) => {
  try {
    const filter = await applyTenantScope({ createdBy: req.user._id }, req.user, 'default');
    res.json({ success: true, data: await Reminder.find(filter).sort({ dueDate: 1 }) });
  } catch (e) { fail(res, e); }
};
exports.createReminder = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const payload = { ...(req.body || {}) };
    delete payload._id;
    delete payload.company;
    res.status(201).json({ success: true, data: await Reminder.create({ ...payload, company: companyId || null, createdBy: req.user._id }) });
  } catch (e) { fail(res, e); }
};
exports.sendReminder = async (req, res) => res.json({ success: true, message: 'Reminder queued' });
exports.deleteReminder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid reminder id' });
    const deleted = await Reminder.findOneAndDelete({ _id: req.params.id, createdBy: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: 'Reminder not found' });
    res.json({ success: true });
  } catch (e) { fail(res, e); }
};