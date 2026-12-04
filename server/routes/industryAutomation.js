const express = require('express');
const { protect, checkModuleAccess, authorize } = require('../middlewares/auth');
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
router.get('/presets', protect, checkModuleAccess('sales'), getIndustryPresets);
router.get('/dashboard', protect, checkModuleAccess('sales'), getIndustryAutomationDashboard);
router.patch('/bookings/:id/status', protect, checkModuleAccess('sales'), updateBookingStatus);
router.post('/retention/run', protect, checkModuleAccess('sales'), authorize('super_admin', 'admin', 'sales_manager'), triggerRetentionRemindersNow);

module.exports = router;
