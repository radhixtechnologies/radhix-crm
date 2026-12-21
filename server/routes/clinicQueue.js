const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess, requireIndustrySuite } = require('../middlewares/auth');
const controller = require('../controllers/industry/clinicQueueController');

router.use(protect, checkModuleAccess('sales'), requireIndustrySuite('healthcare'));

router.get('/', controller.getQueueBoard);
router.post('/tokens', controller.issueToken);
router.patch('/tokens/:id/status', controller.updateTokenStatus);
router.put('/tokens/:id/prescription', controller.savePrescription);

module.exports = router;
