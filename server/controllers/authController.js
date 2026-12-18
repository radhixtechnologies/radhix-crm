const authService = require('../services/authService');

const sendResult = (promise, res, next) => promise.then((result) => res.status(result.statusCode || 200).json(result)).catch(next);

exports.login = (req, res, next) => {
  const { email, password } = req.body || {};
  return sendResult(authService.login(email, password, req.ip, req.get('user-agent'), req.body?.verificationCode), res, next);
};
exports.logout = (req, res, next) => sendResult(authService.logout(req.headers.authorization?.replace('Bearer ', '')), res, next);
exports.logoutAll = (req, res, next) => sendResult(authService.logoutAll(req.user._id), res, next);
exports.getMe = (req, res, next) => sendResult(authService.getCurrentUser(req.user._id), res, next);
exports.getPermissions = (req, res, next) => {
  Promise.resolve(authService.getUserPermissions(req.user))
    .then((data) => res.json({ success: true, data }))
    .catch(next);
};
exports.revokeSession = (req, res, next) => sendResult(authService.revokeSession(req.user._id, req.params.id, req.sessionId), res, next);
exports.getSessions = (req, res, next) => sendResult(authService.getUserSessions(req.user._id, req.sessionId), res, next);
exports.updateProfile = (req, res, next) => sendResult(authService.updateProfile(req.user._id, req.body || {}), res, next);
exports.changePassword = (req, res, next) => {
  const { currentPassword, newPassword } = req.body || {};
  return sendResult(authService.changePassword(req.user._id, currentPassword, newPassword, req.sessionId), res, next);
};
exports.forgotPassword = (req, res, next) => sendResult(authService.forgotPassword((req.body || {}).email), res, next);
exports.resetPassword = (req, res, next) => sendResult(authService.resetPassword(req.params.resettoken, (req.body || {}).password), res, next);
exports.sendSignupOtp = (req, res, next) => sendResult(authService.sendSignupOtp(req.body || {}), res, next);
exports.signupWorkspace = (req, res, next) => sendResult(authService.signupWorkspace(req.body || {}, req.ip, req.get('user-agent')), res, next);
exports.register = (req, res, next) => sendResult(authService.register(req.body || {}, req.user), res, next);
exports.adminResetPassword = (req, res, next) => sendResult(authService.adminResetPassword(req.params.userId, (req.body || {}).newPassword, req.user), res, next);
exports.generateTemporaryPassword = (req, res, next) => sendResult(authService.generateTemporaryPassword(req.params.userId, req.user), res, next);
