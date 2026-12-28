const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/landingPageController');

const publicLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

// Public routes FIRST (static before dynamic)
router.get('/public/:slug', controller.getPublicLandingPage);
router.post('/public/:slug/lead', publicLimiter, controller.submitPublicLandingLead);

// Authenticated routes
router.use(protect, checkModuleAccess('marketing'));
router.route('/')
  .get(controller.listLandingPages)
  .post(controller.createLandingPage);
router.delete('/:id', controller.deleteLandingPage);

module.exports = router;
