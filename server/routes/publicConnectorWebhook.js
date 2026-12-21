const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const controller = require('../controllers/marketplaceController');

const limiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 120,
  message: { success: false, message: 'Rate limit exceeded' },
});

router.get('/:provider', limiter, controller.receiveConnectorWebhook);
router.post('/:provider', limiter, controller.receiveConnectorWebhook);

module.exports = router;
