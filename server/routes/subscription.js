const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const { subscriptionPaymentRateLimit } = require('../middlewares/rateLimits');
const subscriptionController = require('../controllers/subscriptionController');

// Public or logged-in plans catalog
router.get('/plans', subscriptionController.getPlans);

// Tenant routes (Company Admin)
router.get('/my-subscription', protect, authorize('super_admin', 'admin'), subscriptionController.getMySubscription);
router.put('/company-settings', protect, authorize('super_admin', 'admin'), subscriptionController.updateCompanySettings);
router.post('/change-plan', protect, authorize('super_admin', 'admin'), subscriptionController.changePlan);
router.post('/payment-order', protect, authorize('super_admin', 'admin'), subscriptionPaymentRateLimit, subscriptionController.createPaymentOrder);
router.post('/verify-payment', protect, authorize('super_admin', 'admin'), subscriptionPaymentRateLimit, subscriptionController.verifySubscriptionPayment);

// SuperAdmin SaaS Management
router.get('/tenants', protect, authorize('super_admin'), subscriptionController.getAllTenants);
router.post('/tenants', protect, authorize('super_admin'), subscriptionController.createTenantCompany);
router.put('/tenants/:id', protect, authorize('super_admin'), subscriptionController.updateTenantSubscription);
router.get('/tenants/:id/details', protect, authorize('super_admin'), subscriptionController.getTenantDetails);
router.post('/tenants/:id/impersonate', protect, authorize('super_admin'), subscriptionController.impersonateTenant);
router.post('/tenants/:id/reset-password', protect, authorize('super_admin'), subscriptionController.resetTenantPassword);
router.put('/tenants/:id/profile', protect, authorize('super_admin'), subscriptionController.updateTenantCompanyProfile);

module.exports = router;

