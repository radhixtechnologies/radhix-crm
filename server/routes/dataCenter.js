const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/dataCenterController');

router.use(protect, authorize('super_admin', 'admin'));
router.get('/export', ctrl.exportTenantData);
router.post('/seed-demo', ctrl.seedDemoData);
router.delete('/cleanup-demo', ctrl.cleanupDemoData);

module.exports = router;
