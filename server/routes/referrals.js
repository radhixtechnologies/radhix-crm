const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const ctrl = require('../controllers/referralController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 60 });

// Public click tracking BEFORE protect
router.get('/public/track/:code', limiter, ctrl.trackReferralClick);

router.use(protect);
router.get('/', ctrl.getMyReferral);
router.post('/generate', ctrl.generateReferral);
router.post('/claim-payout', ctrl.claimPayout);

module.exports = router;
