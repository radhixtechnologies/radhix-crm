const express = require('express');
const router = express.Router();
const {
  register,
  login,
  logout,
  logoutAll,
  getMe,
  updateProfile,
  changePassword,
  forgotPassword,
  resetPassword,
  getSessions,
  revokeSession,
  getPermissions,
  adminResetPassword,
  generateTemporaryPassword,
  sendSignupOtp,
  signupWorkspace,
} = require('../controllers/authController');
const { protect, authorize } = require('../middlewares/auth');
const checkDatabaseConnection = require('../middlewares/dbCheck');
const { loginRateLimit, passwordRecoveryRateLimit, signupRateLimit } = require('../middlewares/rateLimits');
const { getInviteDetails, acceptInvite } = require('../controllers/inviteController');

// Public routes
router.post('/login', loginRateLimit, checkDatabaseConnection, login);
router.post('/send-signup-otp', signupRateLimit, checkDatabaseConnection, sendSignupOtp);
router.post('/signup-workspace', signupRateLimit, checkDatabaseConnection, signupWorkspace);
router.get('/invite/:token', checkDatabaseConnection, getInviteDetails);
router.post('/accept-invite/:token', signupRateLimit, checkDatabaseConnection, acceptInvite);
router.post('/forgotpassword', passwordRecoveryRateLimit, forgotPassword);
router.put('/resetpassword/:resettoken', passwordRecoveryRateLimit, resetPassword);

const factor = require('../services/loginFactor');
const { asyncHandler } = require('../utils/asyncHandler');
const { rateLimit } = require('express-rate-limit');
const factorLimit = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, keyGenerator: req => String(req.user._id),
  message: { success: false, message: 'Too many attempts. Try again in 15 minutes.' },
});
router.get('/factor', protect, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ success: true, data: await factor.status(req.user._id) });
}));
for (const action of ['setup', 'confirm', 'disable']) {
  router.post('/factor/' + action, protect, factorLimit, asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const data = await factor[action](req.user._id, req.body?.password, req.body?.code);
    res.json({ success: true, data });
  }));
}

// Protected routes
router.post('/register', protect, register);
router.post('/logout', protect, logout);
router.post('/logout-all', protect, logoutAll);
router.get('/me', protect, getMe);
router.get('/permissions', protect, getPermissions);
router.get('/sessions', protect, (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); }, getSessions);
router.delete('/sessions/:id', protect, revokeSession);
router.put('/updateprofile', protect, updateProfile);
router.put('/changepassword', protect, changePassword);

// Admin routes for password reset
router.post('/admin/reset-password/:userId', protect, authorize('super_admin', 'admin'), adminResetPassword);
router.post('/admin/generate-temp-password/:userId', protect, authorize('super_admin', 'admin'), generateTemporaryPassword);

const securitySettingsController = require('../controllers/securitySettingsController');
router.get('/workspace-security', protect, securitySettingsController.getWorkspaceSecurity);
router.put('/workspace-security', protect, securitySettingsController.updateWorkspaceSecurity);
router.get('/setup-status', protect, securitySettingsController.getSetupWizardStatus);

module.exports = router;
