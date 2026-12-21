const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/finance/paymentRecoveryController');

router.use(protect, checkModuleAccess('finance'));

router.get('/', controller.getRecoveryQueue);
router.put('/settings', controller.updateRecoverySettings);
router.post('/:invoiceId/remind', controller.sendRecoveryReminder);

module.exports = router;
