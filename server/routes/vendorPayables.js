const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/vendorPayableController');

router.use(protect, checkModuleAccess('finance'));
router.get('/', ctrl.getOverview);
router.post('/vendors', ctrl.createVendor);
router.delete('/vendors/:id', ctrl.deleteVendor);
router.post('/bills', ctrl.createBill);
router.post('/bills/:id/pay', ctrl.recordBillPayment);
router.delete('/bills/:id', ctrl.deleteBill);

module.exports = router;
