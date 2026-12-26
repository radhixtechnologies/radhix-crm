const mongoose = require('mongoose');
const Role = require('../models/Role');
const logActivity = require('../utils/activityLogger');

const MODULES = ['sales', 'hrm', 'finance', 'marketing', 'inventory', 'support', 'reports_analytics', 'employee'];
const ACTIONS = ['view', 'create', 'edit', 'delete', 'export'];

exports.listRoles = async (req, res) => {
  try {
    const roles = await Role.find().sort({ level: -1, name: 1 }).lean();
    res.json({ success: true, data: roles, modules: MODULES, actions: ACTIONS });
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
            cleanPerms[mod][act] = Boolean(permissions[mod][act]);
          }
        }
      }
      role.permissions = cleanPerms;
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
