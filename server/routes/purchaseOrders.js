const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/finance/purchaseOrderController');

router.use(protect, checkModuleAccess('finance'));

router.route('/')
  .get(controller.getPurchaseOrders)
  .post(controller.createPurchaseOrder);

router.route('/:id')
  .put(controller.updatePurchaseOrder)
  .delete(controller.deletePurchaseOrder);

router.post('/:id/convert-to-expense', controller.convertPoToExpense);

module.exports = router;
