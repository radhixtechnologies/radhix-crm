const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Role');
const Company = require('../models/Company');
const { getJwtSecret } = require('../utils/jwtSecret');
const {
  isSubscriptionCurrent,
  isPlanModuleAllowed,
  isPlanSuiteAllowed,
} = require('../utils/subscriptionEntitlements');

const getRole = (user) => typeof user?.role === 'object' ? user.role.slug : user?.role;
const isEmployeeRole = (role) => role === 'employee' || /_employee$/.test(role || '');

exports.getRoleSlug = getRole;
exports.isEmployeeRole = isEmployeeRole;

exports.protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'Not authorized' });
    const decoded = jwt.verify(header.slice(7), getJwtSecret());
    const user = await User.findById(decoded.id).populate({
      path: 'company',
      populate: { path: 'subscription.plan' },
    });
    if (!user || !user.isActive) return res.status(401).json({ success: false, message: 'Not authorized' });
    if (!user.company) {
      const owned = await Company.findOne({ owner: user._id });
      if (owned) {
        user.company = owned;
        await User.findByIdAndUpdate(user._id, { company: owned._id });
      }
    }
    req.user = user;
    next();
  } catch (error) {
    res.status(401).json({ success: false, message: 'Not authorized' });
  }
};

exports.optionalAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const decoded = jwt.verify(header.slice(7), getJwtSecret());
      const user = await User.findById(decoded.id).populate({
        path: 'company',
        populate: { path: 'subscription.plan' },
      });
      if (user && user.isActive) {
        if (!user.company) {
          const owned = await Company.findOne({ owner: user._id });
          if (owned) {
            user.company = owned;
            await User.findByIdAndUpdate(user._id, { company: owned._id });
          }
        }
        req.user = user;
      }
    }
    next();
  } catch (error) {
    next();
  }
};

exports.authorize = (...allowedRoles) => (req, res, next) => {
  const roles = allowedRoles.flat();
  if (!roles.includes(getRole(req.user))) return res.status(403).json({ success: false, message: 'Not authorized for this action' });
  next();
};

exports.requireRole = exports.authorize;
const hasModulePermission = async (user, moduleName) => {
  const role = getRole(user);

  if (role === 'super_admin') return true;

  const isEmployeeRole = role === 'employee' || /_employee$/.test(role || '');
  const isAdminRole = role === 'admin' || /_admin$/.test(role || '') || /_manager$/.test(role || '');

  if (moduleName === 'employee' && (isEmployeeRole || isAdminRole)) {
    return true;
  }

  if (user?.modulesAccess?.all === true || user?.modulesAccess?.[moduleName] === true) return true;

  const roleRecord = typeof user?.role === 'object' && Array.isArray(user.role.modules)
    ? user.role
    : await Role.findOne({ slug: role }).select('modules').lean();

  return Boolean(roleRecord?.modules?.includes(moduleName));
};

exports.hasModulePermission = hasModulePermission;

exports.checkModuleAccess = (moduleName) => async (req, res, next) => {
  try {
    if (getRole(req.user) === 'super_admin') return next();
    const company = req.user?.company;
    if (!company) {
      return res.status(403).json({ success: false, message: 'A company workspace is required to access this module' });
    }

    if (!isSubscriptionCurrent(company.subscription)) {
      return res.status(403).json({ success: false, message: 'Your workspace subscription is inactive or expired' });
    }

    if (!isPlanModuleAllowed(company.subscription?.plan, moduleName)) {
      return res.status(403).json({ success: false, message: `Your workspace plan does not include the ${moduleName} module` });
    }

    if (await hasModulePermission(req.user, moduleName)) return next();

    return res.status(403).json({ success: false, message: `Access denied for ${moduleName} module` });
  } catch (error) {
    return next(error);
  }
};

exports.checkAnyModuleAccess = (...moduleNames) => async (req, res, next) => {
  try {
    if (getRole(req.user) === 'super_admin') return next();
    const company = req.user?.company;
    if (!company) {
      return res.status(403).json({ success: false, message: 'A company workspace is required to access this module' });
    }

    if (!isSubscriptionCurrent(company.subscription)) {
      return res.status(403).json({ success: false, message: 'Your workspace subscription is inactive or expired' });
    }

    const allowedModules = moduleNames.flat();
    for (const moduleName of allowedModules) {
      if (isPlanModuleAllowed(company.subscription?.plan, moduleName) && await hasModulePermission(req.user, moduleName)) {
        return next();
      }
    }

    return res.status(403).json({
      success: false,
      message: `Access denied for ${allowedModules.join('/')} module`,
    });
  } catch (error) {
    return next(error);
  }
};

exports.requireIndustrySuite = (suiteId) => (req, res, next) => {
  const role = getRole(req.user);
  if (role === 'super_admin') return next();

  const company = req.user?.company;
  if (!company) {
    return res.status(403).json({ success: false, message: 'A company workspace is required to access this industry suite' });
  }

  if (!isSubscriptionCurrent(company.subscription)) {
    return res.status(403).json({ success: false, message: 'Your workspace subscription is inactive or expired' });
  }

  const normalizedTarget = String(suiteId || '').toLowerCase().trim();
  if (isPlanSuiteAllowed(company, normalizedTarget)) return next();

  return res.status(403).json({
    success: false,
    message: `Access denied: Your workspace plan does not include the "${normalizedTarget}" industry suite.`,
  });
};
