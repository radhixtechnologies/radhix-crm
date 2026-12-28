const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/recurringInvoiceController');

router.use(protect, checkModuleAccess('finance'));
router.route('/').get(ctrl.listRecurring).post(ctrl.createRecurring);
router.patch('/:id/toggle', ctrl.toggleRecurring);
router.post('/:id/generate-now', ctrl.generateNow);
router.delete('/:id', ctrl.deleteRecurring);

module.exports = router;
