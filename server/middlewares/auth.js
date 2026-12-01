const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Role');
const Company = require('../models/Company');
const { getJwtSecret } = require('../utils/jwtSecret');

const getRole = (user) => typeof user?.role === 'object' ? user.role.slug : user?.role;

exports.protect = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return res.status(401).json({ success: false, message: 'Not authorized' });
    const decoded = jwt.verify(header.slice(7), getJwtSecret());
    const user = await User.findById(decoded.id).populate('company');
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
      const user = await User.findById(decoded.id).populate('company');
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

  if (user?.modulesAccess?.[moduleName] === true) return true;

  const roleRecord = typeof user?.role === 'object' && Array.isArray(user.role.modules)
    ? user.role
    : await Role.findOne({ slug: role }).select('modules').lean();

  return Boolean(roleRecord?.modules?.includes(moduleName));
};

exports.hasModulePermission = hasModulePermission;

exports.checkModuleAccess = (moduleName) => async (req, res, next) => {
  try {
    if (await hasModulePermission(req.user, moduleName)) return next();

    return res.status(403).json({ success: false, message: `Access denied for ${moduleName} module` });
  } catch (error) {
    return next(error);
  }
};

exports.checkAnyModuleAccess = (...moduleNames) => async (req, res, next) => {
  try {
    const allowedModules = moduleNames.flat();
    for (const moduleName of allowedModules) {
      if (await hasModulePermission(req.user, moduleName)) {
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
