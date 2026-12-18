const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const { subscriptionPaymentRateLimit } = require('../middlewares/rateLimits');
const subscriptionController = require('../controllers/subscriptionController');

// Public or logged-in plans catalog
router.get('/plans', subscriptionController.getPlans);

// Tenant routes (Company Admin)
router.get('/my-subscription', protect, authorize('super_admin', 'admin'), subscriptionController.getMySubscription);
router.get('/payments', protect, authorize('super_admin', 'admin'), subscriptionController.getSubscriptionPayments);
router.get('/payments/:id/invoice', protect, authorize('super_admin', 'admin'), subscriptionController.downloadSubscriptionInvoicePdf);
router.get('/onboarding-status', protect, authorize('super_admin', 'admin'), subscriptionController.getOnboardingStatus);
router.patch('/onboarding-dismiss', protect, authorize('super_admin', 'admin'), subscriptionController.dismissOnboarding);
router.put('/company-settings', protect, authorize('super_admin', 'admin'), subscriptionController.updateCompanySettings);
router.post('/change-plan', protect, authorize('super_admin', 'admin'), subscriptionController.changePlan);
router.post('/validate-coupon', protect, authorize('super_admin', 'admin'), subscriptionController.validateCoupon);
router.post('/payment-order', protect, authorize('super_admin', 'admin'), subscriptionPaymentRateLimit, subscriptionController.createPaymentOrder);
router.post('/verify-payment', protect, authorize('super_admin', 'admin'), subscriptionPaymentRateLimit, subscriptionController.verifySubscriptionPayment);

// SuperAdmin SaaS Management
router.get('/coupons', protect, authorize('super_admin'), subscriptionController.getCoupons);
router.post('/coupons', protect, authorize('super_admin'), subscriptionController.createCoupon);
router.patch('/coupons/:id', protect, authorize('super_admin'), subscriptionController.toggleCouponStatus);
router.delete('/coupons/:id', protect, authorize('super_admin'), subscriptionController.deleteCoupon);
router.get('/saas-analytics', protect, authorize('super_admin'), subscriptionController.getSaasAnalytics);
router.get('/plans/manage', protect, authorize('super_admin'), subscriptionController.getManagePlans);
router.post('/plans', protect, authorize('super_admin'), subscriptionController.createOrUpdatePlan);
router.put('/plans/:id', protect, authorize('super_admin'), subscriptionController.createOrUpdatePlan);
router.get('/tenants', protect, authorize('super_admin'), subscriptionController.getAllTenants);
router.post('/tenants', protect, authorize('super_admin'), subscriptionController.createTenantCompany);
router.put('/tenants/:id', protect, authorize('super_admin'), subscriptionController.updateTenantSubscription);
router.patch('/tenants/:id/status', protect, authorize('super_admin'), subscriptionController.updateTenantStatus);
router.get('/tenants/:id/details', protect, authorize('super_admin'), subscriptionController.getTenantDetails);
router.post('/tenants/:id/impersonate', protect, authorize('super_admin'), subscriptionController.impersonateTenant);
router.post('/tenants/:id/reset-password', protect, authorize('super_admin'), subscriptionController.resetTenantPassword);
router.put('/tenants/:id/profile', protect, authorize('super_admin'), subscriptionController.updateTenantCompanyProfile);

module.exports = router;

