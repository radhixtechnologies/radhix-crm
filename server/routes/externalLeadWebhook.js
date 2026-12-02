const express = require('express');
const { receiveExternalLeadWebhook } = require('../controllers/sales/leadRoutingController');

const router = express.Router();

// Support both GET (Justdial HTTP Push query params) and POST (JSON / form-urlencoded webhooks)
router.get('/:provider', receiveExternalLeadWebhook);
router.post('/:provider', receiveExternalLeadWebhook);

module.exports = router;
