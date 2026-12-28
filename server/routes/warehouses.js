const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/warehouseController');

router.use(protect, checkModuleAccess('inventory'));
router.route('/').get(ctrl.listWarehouses).post(ctrl.createWarehouse);
router.post('/transfer', ctrl.transferStock);

module.exports = router;
