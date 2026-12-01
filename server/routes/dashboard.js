const express = require('express');
const router = express.Router();
const {
  getSuperAdminOverview,
  getHRMInsights,
  getAttendanceOverview,
  getSalesSummary,
  getFinanceSummary,
  getNotifications,
  getActivityLog,
} = require('../controllers/dashboardController');
const { protect, authorize } = require('../middlewares/auth');

// All routes require authentication
router.use(protect);

// System & Admin Overview routes
router.get('/superadmin/overview', authorize('super_admin', 'admin'), getSuperAdminOverview);
router.get('/superadmin/hrm', authorize('super_admin', 'admin', 'hrm_admin'), getHRMInsights);
router.get('/superadmin/attendance', authorize('super_admin', 'admin', 'hrm_admin'), getAttendanceOverview);
router.get('/superadmin/sales', authorize('super_admin', 'admin', 'sales_manager', 'sales_admin'), getSalesSummary);
router.get('/superadmin/finance', authorize('super_admin', 'admin', 'finance_manager'), getFinanceSummary);
router.get('/superadmin/notifications', authorize('super_admin', 'admin'), getNotifications);
router.get('/superadmin/activity', authorize('super_admin', 'admin'), getActivityLog);

module.exports = router;

