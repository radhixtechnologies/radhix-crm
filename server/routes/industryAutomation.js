const express = require('express');
const { protect } = require('../middlewares/auth');
const {
  getIndustryPresets,
  getPublicBookingConfig,
  createPublicBooking,
  getIndustryAutomationDashboard,
  updateBookingStatus,
  triggerRetentionRemindersNow,
} = require('../controllers/industryAutomationController');

const router = express.Router();

// Public Booking Routes (No auth required)
router.get('/public/book', getPublicBookingConfig);
router.get('/public/book/:vertical', getPublicBookingConfig);
router.post('/public/book', createPublicBooking);

// Protected CRM Industry Automation Routes
router.get('/presets', protect, getIndustryPresets);
router.get('/dashboard', protect, getIndustryAutomationDashboard);
router.patch('/bookings/:id/status', protect, updateBookingStatus);
router.post('/retention/run', protect, triggerRetentionRemindersNow);

module.exports = router;
