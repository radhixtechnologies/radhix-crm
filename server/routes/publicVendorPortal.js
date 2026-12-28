const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/vendorPortalController');

// Public token-scoped vendor endpoints (no JWT required)
router.get('/:kind/:token', ctrl.getPublicVendorDocument);
router.post('/po/:token/respond', ctrl.respondPublicPo);
router.post('/rfq/:token/quote', ctrl.submitPublicRfqQuote);

module.exports = router;
