const express = require('express');
const { verifyWhatsAppWebhook, receiveWhatsAppWebhook } = require('../controllers/whatsappInboxController');

const router = express.Router();

router.get('/', verifyWhatsAppWebhook);
router.post('/', receiveWhatsAppWebhook);

module.exports = router;
