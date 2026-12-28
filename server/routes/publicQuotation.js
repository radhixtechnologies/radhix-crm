const express = require('express');
const { getPublicQuotation, respondPublicQuotation, trackPublicQuotationEngagement } = require('../controllers/sales/quotationController');

const router = express.Router();

router.get('/:token', getPublicQuotation);
router.post('/:token/respond', respondPublicQuotation);
router.post('/:token/engagement', trackPublicQuotationEngagement);

module.exports = router;
