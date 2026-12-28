const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const c = require('../controllers/ecosystemController');

router.use(protect);

router.get('/overview', c.getOverview);

router.post('/webhooks', authorize('super_admin', 'admin'), c.createWebhook);
router.patch('/webhooks/:id/toggle', authorize('super_admin', 'admin'), c.toggleWebhook);
router.post('/webhooks/:id/test', authorize('super_admin', 'admin'), c.testWebhook);
router.delete('/webhooks/:id', authorize('super_admin', 'admin'), c.deleteWebhook);

router.post('/loyalty', c.createLoyaltyAccount);
router.post('/loyalty/:id/adjust', c.adjustLoyaltyPoints);

router.post('/dnd', c.addDnd);
router.delete('/dnd/:id', authorize('super_admin', 'admin', 'sales_manager'), c.deleteDnd);

module.exports = router;
