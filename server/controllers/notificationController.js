const Notification = require('../models/Notification');

exports.getNotifications = async (req, res) => {
  try {
    const limit = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit)) || 50));
    const where = { user: req.user._id };
    if (req.query.unread === 'true') where.isRead = false;
    const [notifications, unreadCount, total] = await Promise.all([
      Notification.find(where).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
      Notification.countDocuments({ user: req.user._id, isRead: false }),
      Notification.countDocuments({ user: req.user._id }),
    ]);
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: notifications, unreadCount, total });
  } catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.getUnreadCount = async (req, res) => {
  try { res.json({ success: true, count: await Notification.countDocuments({ user: req.user._id, isRead: false }) }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.markAsRead = async (req, res) => {
  try { const data = await Notification.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { isRead: true }, { new: true }); res.json({ success: true, data }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.markAllAsRead = async (req, res) => {
  try { await Notification.updateMany({ user: req.user._id, isRead: false }, { isRead: true }); res.json({ success: true }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.deleteNotification = async (req, res) => {
  try { await Notification.deleteOne({ _id: req.params.id, user: req.user._id }); res.json({ success: true }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.deleteAllNotifications = async (req, res) => {
  try { await Notification.deleteMany({ user: req.user._id }); res.json({ success: true }); }
  catch (error) { res.status(500).json({ success: false, message: error.message }); }
};
exports.syncReads = async (req, res) => {
  const { ids, session } = req.body || {};
  if (!req.sessionId || session !== String(req.sessionId)) {
    return res.status(403).json({ success: false, message: 'Session changed' });
  }
  if (!Array.isArray(ids) || !ids.length || ids.length > 100 ||
      !ids.every(id => typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id))) {
    return res.status(400).json({ success: false, message: 'Invalid notification list' });
  }
  await Notification.updateMany({ user: req.user._id, _id: { $in: ids }, isRead: false }, { isRead: true });
  return res.json({ success: true });
};
