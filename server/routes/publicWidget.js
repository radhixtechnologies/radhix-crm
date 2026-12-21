const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/publicWidgetController');

const widgetLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: { success: false, message: 'Too many submissions. Please try again later.' },
});

// Static script & authenticated config placed BEFORE :companyId
router.get('/widget.js', controller.serveWidgetScript);
router.get('/settings/me', protect, checkModuleAccess('sales'), controller.getMyWidgetSettings);
router.put('/settings/me', protect, checkModuleAccess('sales'), controller.updateMyWidgetSettings);

// Public embed endpoints (CORS enabled inside controller for customer websites)
router.options('/:companyId/lead', (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.sendStatus(204);
});
router.get('/:companyId/config', controller.getWidgetPublicConfig);
router.post('/:companyId/lead', widgetLimiter, controller.submitWidgetLead);

module.exports = router;
