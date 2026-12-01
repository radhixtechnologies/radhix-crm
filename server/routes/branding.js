const express = require('express');
const router = express.Router();
const brandingController = require('../controllers/brandingController');
const { protect, optionalAuth, authorize } = require('../middlewares/auth');

// Public route for public previews and unauthenticated views
router.get('/public', brandingController.getPublicBranding);

// Branding endpoint (safe for unauthenticated visitors and authenticated users)
router.get('/', optionalAuth, brandingController.getBranding);
router.put('/', protect, authorize('super_admin', 'admin'), brandingController.updateBranding);
router.post('/reset', protect, authorize('super_admin', 'admin'), brandingController.resetBranding);

module.exports = router;

