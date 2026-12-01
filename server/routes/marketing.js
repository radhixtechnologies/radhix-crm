const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess, checkAnyModuleAccess } = require('../middlewares/auth');
const emailController = require('../controllers/emailController');
const segmentController = require('../controllers/segmentController');
const automationController = require('../controllers/automationController');
const marketingReportsController = require('../controllers/marketingReportsController');
const whatsappController = require('../controllers/whatsappController');
const whatsappInboxController = require('../controllers/whatsappInboxController');

router.use(protect);

// WhatsApp Marketing & Live Inbox Routes (accessible to Marketing or Sales module users)
const allowWhatsAppUsers = checkAnyModuleAccess('marketing', 'sales');
router.get('/whatsapp/campaigns', allowWhatsAppUsers, whatsappController.getCampaigns);
router.get('/whatsapp/templates', allowWhatsAppUsers, whatsappController.getTemplates);
router.post('/whatsapp/templates', allowWhatsAppUsers, whatsappController.createTemplate);
router.post('/whatsapp/send-single', allowWhatsAppUsers, whatsappController.sendSingle);
router.post('/whatsapp/broadcast', allowWhatsAppUsers, whatsappController.sendBroadcast);
router.get('/whatsapp/status', allowWhatsAppUsers, whatsappController.getStatus);
router.get('/whatsapp/inbox/threads', allowWhatsAppUsers, whatsappInboxController.getInboxThreads);
router.get('/whatsapp/inbox/messages/:phone', allowWhatsAppUsers, whatsappInboxController.getThreadMessages);
router.post('/whatsapp/inbox/send', allowWhatsAppUsers, whatsappInboxController.sendInboxReply);
router.post('/whatsapp/inbox/simulate-reply', allowWhatsAppUsers, whatsappInboxController.simulateInboundClientReply);

// Remaining Marketing-only Routes
router.use(checkModuleAccess('marketing'));

// Email Routes
router.get('/emails', emailController.getAllEmails);
router.get('/emails/:id', emailController.getEmailById);
router.post('/emails', emailController.createEmail);
router.put('/emails/:id', emailController.updateEmail);
router.delete('/emails/:id', emailController.deleteEmail);
router.post('/emails/:id/schedule', emailController.scheduleEmail);
router.post('/emails/:id/send', emailController.sendEmail);
router.post('/emails/:id/test', emailController.sendTestEmail);
router.get('/emails/:id/analytics', emailController.getEmailAnalytics);

// Segment Routes
router.get('/segments', segmentController.getAllSegments);
router.get('/segments/:id', segmentController.getSegmentById);
router.get('/segments/:id/resolve', segmentController.resolveSegmentMembers);
router.post('/segments/:id/refresh', segmentController.refreshSegment);
router.post('/segments', segmentController.createSegment);
router.put('/segments/:id', segmentController.updateSegment);
router.delete('/segments/:id', segmentController.deleteSegment);

// Automation Routes
router.get('/automations', automationController.getAllAutomations);
router.get('/automations/:id', automationController.getAutomationById);
router.post('/automations', automationController.createAutomation);
router.put('/automations/:id', automationController.updateAutomation);
router.delete('/automations/:id', automationController.deleteAutomation);
router.patch('/automations/:id/status', automationController.toggleAutomationStatus);
router.get('/automations/:id/history', automationController.getAutomationHistory);
router.post('/automations/:id/test', automationController.testAutomation);
router.post('/automations/:id/trigger', automationController.triggerAutomation);
router.get('/automations/:id/stats', automationController.getAutomationStats);

// Marketing Reports Routes
router.get('/reports/overview', marketingReportsController.getMarketingOverview);
router.get('/reports/campaigns', marketingReportsController.getCampaignPerformanceReport);
router.get('/reports/emails', marketingReportsController.getEmailAnalyticsReport);
router.get('/reports/lead-sources', marketingReportsController.getLeadSourceAnalysis);
router.get('/reports/funnel', marketingReportsController.getConversionFunnel);
router.post('/reports/export', marketingReportsController.exportMarketingReport);

module.exports = router;
