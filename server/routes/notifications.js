const express = require('express');
const router = express.Router();
const {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  deleteAllNotifications,
} = require('../controllers/notificationController');
const { protect } = require('../middlewares/auth');

router.use(protect);
const browser = require('../services/browserPush');
const { asyncHandler } = require('../utils/asyncHandler');
router.get('/browser', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const publicKey = browser.configuration()?.publicKey || null;
  const registered = await browser.Device.exists({ session: req.sessionId, owner: req.user._id });
  res.json({ publicKey, registered: Boolean(registered) });
}));
router.post('/browser', asyncHandler(browser.subscribe));
router.delete('/browser', asyncHandler(async (req, res) => {
  await browser.Device.deleteOne({ session: req.sessionId, owner: req.user._id });
  res.json({ success: true });
}));

// Get all notifications
router.get('/', getNotifications);

// Get unread count
router.get('/unread-count', getUnreadCount);

// Mark as read
router.put('/:id/read', markAsRead);

router.put('/read-pending', asyncHandler(require('../controllers/notificationController').syncReads));

// Mark all as read
router.put('/read-all', markAllAsRead);

// Delete notification
router.delete('/:id', deleteNotification);

// Delete all notifications
router.delete('/', deleteAllNotifications);

module.exports = router;

