const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const integrationController = require('../controllers/integrationController');

// Public API-Key authenticated lead intake webhook
router.post('/v1/leads', integrationController.receivePublicApiLead);

// Tenant Admin integration settings, SMTP, API keys & GDPR export
router.get('/', protect, authorize('super_admin', 'admin'), integrationController.getIntegrationsSettings);
router.put('/smtp', protect, authorize('super_admin', 'admin'), integrationController.updateSmtpConfig);
router.post('/smtp/test', protect, authorize('super_admin', 'admin'), integrationController.testSmtpConfig);
router.post('/api-keys', protect, authorize('super_admin', 'admin'), integrationController.createApiKey);
router.delete('/api-keys/:keyId', protect, authorize('super_admin', 'admin'), integrationController.revokeApiKey);
router.get('/export-workspace', protect, authorize('super_admin', 'admin'), integrationController.exportWorkspaceData);

module.exports = router;
