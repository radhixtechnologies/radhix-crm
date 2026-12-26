const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/commissionController');

router.use(protect, authorize('super_admin', 'admin', 'sales_manager', 'finance_manager'));
router.get('/overview', ctrl.getOverview);
router.post('/rules', ctrl.createRule);
router.delete('/rules/:id', ctrl.deleteRule);
router.post('/calculate', ctrl.runCalculation);
router.patch('/entries/:id/status', ctrl.updateEntryStatus);

module.exports = router;
