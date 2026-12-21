const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/industry/posController');

router.use(protect, checkModuleAccess('sales'));

router.get('/catalog', controller.getPosCatalog);
router.get('/orders', controller.getPosOrdersAndZReport);
router.post('/orders', controller.createPosOrder);
router.post('/orders/:id/void', controller.voidPosOrder);

module.exports = router;
