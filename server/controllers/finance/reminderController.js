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
exports.sendReminder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid reminder id' });
    }
    const filter = await applyTenantScope({ _id: req.params.id, createdBy: req.user._id }, req.user, 'default');
    const reminder = await Reminder.findOne(filter);
    if (!reminder) {
      return res.status(404).json({ success: false, message: 'Reminder not found' });
    }
    const Notification = require('../../models/Notification');
    await Notification.create({
      user: req.user._id,
      type: 'reminder',
      title: reminder.title || 'Payment Reminder',
      message: reminder.message || `Reminder triggered for due date ${reminder.dueDate ? new Date(reminder.dueDate).toLocaleDateString('en-IN') : 'soon'}.`,
      actionUrl: '/finance/payment-recovery',
      isRead: false,
    });
    res.json({ success: true, message: 'Reminder notification sent!' });
  } catch (e) {
    fail(res, e);
  }
};
exports.deleteReminder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid reminder id' });
    const deleted = await Reminder.findOneAndDelete({ _id: req.params.id, createdBy: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: 'Reminder not found' });
    res.json({ success: true });
  } catch (e) { fail(res, e); }
};