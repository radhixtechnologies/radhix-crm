const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const { getDashboardStats } = require('../controllers/sales/dashboardController');

const { getSalesPlan } = require('../controllers/sales/plannerController');

router.get('/plan', protect, checkModuleAccess('sales'), getSalesPlan);
router.get('/stats', protect, checkModuleAccess('sales'), getDashboardStats);

module.exports = router;
