const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/saasBillingController');

router.use(protect);

router.get('/quotas', ctrl.getQuotaOverview);
router.get('/addons', ctrl.getAddonCatalog);
router.post('/addons/request', authorize('super_admin', 'admin'), ctrl.requestAddonPack);
router.get('/invoices', ctrl.getBillingInvoices);
router.get('/custom-domain', ctrl.getCustomDomain);
router.put('/custom-domain', authorize('super_admin', 'admin'), ctrl.updateCustomDomain);
router.get('/sso', ctrl.getSsoConfig);
router.put('/sso', authorize('super_admin', 'admin'), ctrl.updateSsoConfig);

module.exports = router;
