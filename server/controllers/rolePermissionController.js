const mongoose = require('mongoose');
const Role = require('../models/Role');
const User = require('../models/User');
const logActivity = require('../utils/activityLogger');
const {
  MODULES,
  ACTIONS,
  SUB_FUNCTIONS,
  SUB_FUNCTION_KEYS,
  sanitizePermissionOverrides,
} = require('../utils/permissionCatalog');
const { getTenantCompanyId, isSuperAdminUser } = require('../utils/tenantHelper');

exports.listRoles = async (req, res) => {
  try {
    const roles = await Role.find().sort({ level: -1, name: 1 }).lean();
    res.json({
      success: true,
      data: roles,
      modules: MODULES,
      actions: ACTIONS,
      subFunctions: SUB_FUNCTIONS,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateRolePermissions = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid role id' });
    }
    const role = await Role.findById(req.params.id);
    if (!role) return res.status(404).json({ success: false, message: 'Role not found' });
    if (role.slug === 'super_admin') {
      return res.status(400).json({ success: false, message: 'Super Admin permissions are locked to full access.' });
    }

    const { modules, permissions } = req.body || {};
    if (Array.isArray(modules)) {
      role.modules = Array.from(new Set(modules.filter((m) => MODULES.includes(m))));
    }
    if (permissions && typeof permissions === 'object' && !Array.isArray(permissions)) {
      const cleanPerms = {};
      for (const mod of MODULES) {
        if (permissions[mod] && typeof permissions[mod] === 'object') {
          cleanPerms[mod] = {};
          for (const act of ACTIONS) {
            if (typeof permissions[mod][act] === 'boolean') {
              cleanPerms[mod][act] = permissions[mod][act];
            }
          }
        }
      }
      if (permissions._functions && typeof permissions._functions === 'object') {
        cleanPerms._functions = {};
        for (const [k, v] of Object.entries(permissions._functions)) {
          if (SUB_FUNCTION_KEYS.has(k) && typeof v === 'boolean') {
            cleanPerms._functions[k] = v;
          }
        }
      }
      role.permissions = cleanPerms;
      role.markModified('permissions');
    }

    await role.save();
    await logActivity(req.user._id, 'update_role_permissions', 'settings', 'Role', role._id, {
      slug: role.slug,
      modules: role.modules,
    }, req.ip).catch(() => {});

    res.json({ success: true, message: `Permissions saved for ${role.name}.`, data: role });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.listUsersForOverrides = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const filter = isSuperAdminUser(req.user)
      ? { isActive: { $ne: false } }
      : { company: companyId, isActive: { $ne: false } };
    const users = await User.find(filter)
      .select('name email role department company permissionOverrides')
      .sort({ name: 1 })
      .limit(300)
      .lean();
    res.json({ success: true, data: users });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getUserOverrides = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ success: false, message: 'Invalid user id' });
    }
    const target = await User.findById(req.params.userId)
      .select('name email role department permissionOverrides')
      .lean();
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    const roleDoc = await Role.findOne({ slug: target.role }).select('name slug modules permissions').lean();
    res.json({
      success: true,
      data: {
        user: target,
        role: roleDoc,
        overrides: target.permissionOverrides || { permissions: {}, functions: {} },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateUserOverrides = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ success: false, message: 'Invalid user id' });
    }
    const target = await User.findById(req.params.userId);
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });
    if (String(target.role || '').toLowerCase() === 'super_admin') {
      return res.status(400).json({ success: false, message: 'Super Admin overrides cannot be restricted.' });
    }

    const clean = sanitizePermissionOverrides(req.body || {});
    target.permissionOverrides = clean;
    target.markModified('permissionOverrides');
    await target.save();

    await logActivity(req.user._id, 'update_user_permission_overrides', 'settings', 'User', target._id, {
      targetEmail: target.email,
      overrides: clean,
    }, req.ip).catch(() => {});

    res.json({
      success: true,
      message: `Employee permissions updated for ${target.name}.`,
      data: {
        _id: target._id,
        permissionOverrides: target.permissionOverrides,
      },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
