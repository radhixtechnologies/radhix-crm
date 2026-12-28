const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/launchSuiteController');

router.use(protect);

// Email Block Templates & Open/Click Analytics
router.get('/email-templates', ctrl.listEmailTemplates);
router.post('/email-templates', ctrl.createEmailTemplate);
router.delete('/email-templates/:id', ctrl.deleteEmailTemplate);
router.get('/email-tracking/:emailId', ctrl.getEmailTrackingStats);

// White-Label Agency / Reseller Portal (admin/super_admin only)
router.get('/reseller', authorize('super_admin', 'admin'), ctrl.getResellerAccount);
router.put('/reseller', authorize('super_admin', 'admin'), ctrl.upsertResellerSettings);
router.post('/reseller/sub-tenants', authorize('super_admin', 'admin'), ctrl.addSubTenant);
router.patch('/reseller/sub-tenants/:subId', authorize('super_admin', 'admin'), ctrl.updateSubTenantStatus);
router.delete('/reseller/sub-tenants/:subId', authorize('super_admin', 'admin'), ctrl.deleteSubTenant);

// AI Deal Risk, Discount Approval Guard, KB Bot Simulator & CAPI Preview
router.get('/risk-alerts', ctrl.getDealRiskAlerts);
router.post('/check-discount', ctrl.checkQuoteDiscount);
router.post('/kb-bot/test', ctrl.testKbBot);
router.post('/conversion-preview', authorize('super_admin', 'admin', 'sales_manager'), ctrl.previewConversionPayload);

module.exports = router;
