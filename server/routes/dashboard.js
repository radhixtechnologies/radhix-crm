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
const {
  getSuperAdminCashflow,
  recordDealPayment,
  deleteDealPayment,
  createSuperAdminExpense,
  updateSuperAdminExpense,
  updateSuperAdminExpenseStatus,
  deleteSuperAdminExpense,
  repeatSuperAdminExpense,
} = require('../controllers/superAdminCashflowController');
const { protect, authorize } = require('../middlewares/auth');

// All routes require authentication
router.use(protect);

// System & Admin Overview routes
router.get('/superadmin/overview', authorize('super_admin', 'admin'), getSuperAdminOverview);
router.get('/superadmin/hrm', authorize('super_admin', 'admin', 'hrm_admin'), getHRMInsights);
router.get('/superadmin/attendance', authorize('super_admin', 'admin', 'hrm_admin'), getAttendanceOverview);
router.get('/superadmin/sales', authorize('super_admin', 'admin', 'sales_manager', 'sales_admin'), getSalesSummary);
router.get('/superadmin/finance', authorize('super_admin', 'admin', 'finance_manager'), getFinanceSummary);
router.get('/superadmin/cashflow', authorize('super_admin'), getSuperAdminCashflow);
router.post('/superadmin/cashflow/deal-payment', authorize('super_admin'), recordDealPayment);
router.delete('/superadmin/cashflow/deal-payment/:id', authorize('super_admin'), deleteDealPayment);
router.post('/superadmin/cashflow/expenses', authorize('super_admin'), createSuperAdminExpense);
router.post('/superadmin/cashflow/expenses/:id/repeat', authorize('super_admin'), repeatSuperAdminExpense);
router.put('/superadmin/cashflow/expenses/:id', authorize('super_admin'), updateSuperAdminExpense);
router.patch('/superadmin/cashflow/expenses/:id/status', authorize('super_admin'), updateSuperAdminExpenseStatus);
router.delete('/superadmin/cashflow/expenses/:id', authorize('super_admin'), deleteSuperAdminExpense);
router.get('/superadmin/notifications', authorize('super_admin', 'admin'), getNotifications);
router.get('/superadmin/activity', authorize('super_admin', 'admin'), getActivityLog);

module.exports = router;

