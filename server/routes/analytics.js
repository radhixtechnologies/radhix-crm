const express = require('express');
const router = express.Router();
const { getDashboardAnalytics } = require('../controllers/analyticsController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.get('/dashboard', authorize('super_admin', 'admin', 'sales_manager', 'hrm_admin', 'finance_manager', 'operations_manager'), getDashboardAnalytics);

module.exports = router;

