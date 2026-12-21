const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const controller = require('../controllers/marketplaceController');

// Public OpenAPI JSON
router.get('/openapi.json', controller.getOpenApiSpec);

// Admin-only Tenant Integration Marketplace & Outbound Webhooks
router.use(protect, authorize('super_admin', 'admin'));
router.get('/', controller.getMarketplace);
router.put('/connectors/:provider', controller.saveConnector);
router.post('/connectors/:provider/test', controller.testConnector);
router.delete('/connectors/:provider', controller.deleteConnector);

router.post('/webhooks', controller.createOutboundWebhook);
router.post('/webhooks/:id/test', controller.testOutboundWebhook);
router.delete('/webhooks/:id', controller.deleteOutboundWebhook);

module.exports = router;
