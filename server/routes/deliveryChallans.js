const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/deliveryChallanController');

router.use(protect, authorize('super_admin', 'admin', 'operations_manager', 'finance_manager', 'sales_manager'));
router.route('/').get(ctrl.listChallans).post(ctrl.createChallan);
router.patch('/:id/status', ctrl.updateStatus);
router.post('/:id/convert-invoice', ctrl.convertToInvoice);
router.delete('/:id', ctrl.deleteChallan);

module.exports = router;
