const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/vendorPortalController');

router.use(protect, checkModuleAccess('finance'));
router.post('/po/:id/share-link', ctrl.createPoShareLink);
router.post('/rfq/:id/share-link', ctrl.createRfqShareLink);

module.exports = router;
