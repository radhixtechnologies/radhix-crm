const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/launchSuiteController');

// Public tracking endpoints (loaded by email clients without JWT)
router.get('/open/:emailId', ctrl.trackEmailOpen);
router.get('/click/:emailId', ctrl.trackEmailClick);

module.exports = router;
