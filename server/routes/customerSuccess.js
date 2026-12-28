const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/customerSuccessController');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 40 });

// Public survey endpoints mounted BEFORE protect
router.get('/public/:token', ctrl.getPublicSurvey);
router.post('/public/:token/submit', limiter, ctrl.submitPublicSurvey);

router.use(protect, authorize('super_admin', 'admin', 'sales_manager', 'support_manager', 'accountant', 'finance_manager'));
router.get('/overview', ctrl.getOverview);
router.post('/surveys', ctrl.createSurvey);
router.delete('/surveys/:id', ctrl.deleteSurvey);

module.exports = router;
