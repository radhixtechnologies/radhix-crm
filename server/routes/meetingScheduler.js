const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/meetingSchedulerController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

// Public routes before protect
router.get('/public/:slug', ctrl.getPublicMeetingLink);
router.post('/public/:slug/book', limiter, ctrl.bookPublicSlot);

router.use(protect, checkModuleAccess('sales'));
router.route('/').get(ctrl.listMeetingLinks).post(ctrl.createMeetingLink);
router.delete('/:id', ctrl.deleteMeetingLink);

module.exports = router;
