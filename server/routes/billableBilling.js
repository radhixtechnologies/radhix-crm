const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/billableBillingController');

router.use(protect, checkModuleAccess('finance'));
router.get('/', ctrl.getOverview);
router.post('/convert', ctrl.convertHoursToInvoice);

module.exports = router;
