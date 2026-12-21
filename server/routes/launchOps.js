const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const controller = require('../controllers/launchOpsController');

const publicFormLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

const errorLogLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  message: { success: false, message: 'Rate limited' },
});

// Public marketing / compliance / crash endpoints
router.get('/public/info', controller.getPlatformPublicInfo);
router.post('/public/demo-request', publicFormLimiter, controller.submitPublicDemoLead);
router.post('/client-error', errorLogLimiter, controller.reportClientError);

// Authenticated tenant onboarding, DPDP & help widget endpoints
router.get('/demo-data/status', protect, controller.getDemoDataStatus);
router.post('/demo-data/seed', protect, authorize('super_admin', 'admin'), controller.seedDemoData);
router.delete('/demo-data/clear', protect, authorize('super_admin', 'admin'), controller.clearDemoData);
router.post('/dpdp/deletion-request', protect, authorize('super_admin', 'admin'), controller.requestWorkspaceDeletion);
router.post('/support-request', protect, controller.submitInAppSupportTicket);

// Super Admin Ops Health & Webhook Monitoring
router.get('/ops-health', protect, authorize('super_admin'), controller.getOpsHealth);
router.get('/ops-health/summary-export', protect, authorize('super_admin'), controller.exportPlatformSummary);
router.post('/ops-health/webhooks/:id/replay', protect, authorize('super_admin'), controller.replayWebhookLog);
router.post('/ops-health/test-smtp', protect, authorize('super_admin'), controller.sendTestSmtp);

module.exports = router;
