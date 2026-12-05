const User = require('../models/User');
const logActivity = require('../utils/activityLogger');
const { asyncHandler } = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { getTenantCompanyId, resolveCreatorCompanyId } = require('../utils/tenantHelper');
const ADMIN_MODULE_KEYS = ['employee', 'finance', 'sales', 'hrm', 'marketing', 'inventory', 'support', 'reports_analytics'];

const normalizeModuleAccess = (modulesAccess = {}) => Object.fromEntries(
  ADMIN_MODULE_KEYS.map((module) => [module, modulesAccess[module] === true])
);

// Helper function to get role slug from user object
const getRoleSlug = (user) => {
  if (!user || !user.role) return null;
  return typeof user.role === 'object' ? user.role.slug : user.role;
};

// @desc    Get all users
// @route   GET /api/users
// @access  Private (Super Admin, Admin)
exports.getUsers = asyncHandler(async (req, res) => {
  const { role, search } = req.query;
  let query = {};

  // User.role is stored as a role slug string, not a Role ObjectId.
  if (role) {
    query.role = role;
  }

  // Search functionality
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
    ];
  }

  const userRole = getRoleSlug(req.user);

  // Super admin can see all, admin can see only users in their own company
  if (userRole === 'admin') {
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      throw new AppError('Organization context required to list users', 403);
    }
    query.company = companyId;

    const allowedRoles = ['admin', 'employee', 'sales_employee', 'hrm_employee', 'finance_employee', 'operations_employee', 'management_employee'];

    // If query.role is already set, ensure it's within allowed roles
    if (query.role) {
      if (!allowedRoles.includes(query.role)) query.role = '__not_allowed__';
    } else {
      query.role = { $ne: 'super_admin' };
    }
  }

  const users = await User.find(query)
    .select('-password')
    .populate('company', 'name industry')
    .sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    count: users.length,
    data: users,
  });
});

// @desc    Get single user
// @route   GET /api/users/:id
// @access  Private
exports.getUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id).select('-password');

  if (!user) {
    throw new AppError('User not found', 404);
  }

  const callerRole = getRoleSlug(req.user);
  if (callerRole !== 'super_admin') {
    const callerCompanyId = await getTenantCompanyId(req.user);
    if (!callerCompanyId || String(user.company || '') !== String(callerCompanyId)) {
      throw new AppError('Not authorized to view users from another organization', 403);
    }
  }

  res.status(200).json({
    success: true,
    data: user,
  });
});

// @desc    Create admin user (Super Admin only)
// @route   POST /api/users/admin
// @access  Private (Super Admin)
exports.createAdmin = asyncHandler(async (req, res) => {
  const { name, email, password, modulesAccess } = req.body;

  if (!name || !email || !password) {
    throw new AppError('Name, email, and password are required', 400);
  }

  const userExists = await User.findOne({ email });
  if (userExists) {
    throw new AppError('User already exists', 400);
  }

  const creatorCompanyId = await resolveCreatorCompanyId(req.user).catch(() => null);
  const admin = await User.create({
    name,
    email,
    password,
    role: 'admin',
    company: creatorCompanyId || null,
    modulesAccess: normalizeModuleAccess(modulesAccess),
  });

  // Log activity
  logActivity(req.user._id, 'create', 'settings', 'Admin', admin._id, { modulesAccess }, req.ip).catch(console.error);

  res.status(201).json({
    success: true,
    data: {
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      modulesAccess: admin.modulesAccess,
      createdAt: admin.createdAt,
    },
    message: 'Admin created successfully',
  });
});

// @desc    Get all roles
// @route   GET /api/users/roles
// @access  Private (Super Admin, Admin)
exports.getRoles = asyncHandler(async (req, res) => {
  const Role = require('../models/Role');
  const roles = await Role.find({}).sort({ level: 1 });

  res.status(200).json({
    success: true,
    count: roles.length,
    data: roles,
  });
});

// @desc    Update admin module access
// @route   PUT /api/users/:id/modules
// @access  Private (Super Admin)
exports.updateAdminModules = asyncHandler(async (req, res) => {
  const { modulesAccess } = req.body;
  const admin = await User.findById(req.params.id);

  if (!admin || admin.role !== 'admin') {
    throw new AppError('Admin not found', 404);
  }

  admin.modulesAccess = normalizeModuleAccess(modulesAccess);
  await admin.save();

  // Log activity
  logActivity(req.user._id, 'update', 'settings', 'Admin', admin._id, { modulesAccess }, req.ip).catch(console.error);

  res.status(200).json({
    success: true,
    data: {
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      modulesAccess: admin.modulesAccess,
    },
    message: 'Admin module access updated successfully',
  });
});

// @desc    Update user
// @route   PUT /api/users/:id
// @access  Private (Super Admin, Admin)
exports.updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  const callerRole = getRoleSlug(req.user);
  if (callerRole !== 'super_admin') {
    if (user.role === 'super_admin' || req.body.role === 'super_admin' || req.body.role === 'admin') {
      throw new AppError('Not authorized to modify admin/super admin privileges', 403);
    }
    const callerCompanyId = await getTenantCompanyId(req.user);
    if (!callerCompanyId || String(user.company || '') !== String(callerCompanyId)) {
      throw new AppError('Not authorized to modify users from another organization', 403);
    }
  }

  // Check if email is being changed and if it already exists
  if (req.body.email && req.body.email !== user.email) {
    const emailExists = await User.findOne({ email: req.body.email });
    if (emailExists) {
      throw new AppError('Email already exists', 400);
    }
  }

  // Update fields
  if (req.body.name !== undefined) {
    user.name = req.body.name;
  }
  if (req.body.email !== undefined) {
    user.email = req.body.email;
  }
  if (req.body.password !== undefined && req.body.password !== '') {
    user.password = req.body.password; // Will be hashed by pre-save hook
  }
  if (req.body.modulesAccess !== undefined && callerRole === 'super_admin') {
    user.modulesAccess = req.body.modulesAccess;
  }
  if (req.body.isActive !== undefined) {
    user.isActive = req.body.isActive;
  }
  if (req.body.role !== undefined) {
    user.role = req.body.role;
  }

  await user.save();

  // Log activity
  logActivity(req.user._id, 'update', 'settings', 'User', user._id, req.body, req.ip).catch(console.error);

  const updatedUser = await User.findById(user._id).select('-password');

  res.status(200).json({
    success: true,
    data: updatedUser,
    message: 'User updated successfully',
  });
});

// @desc    Delete user
// @route   DELETE /api/users/:id
// @access  Private (Super Admin, Admin)
exports.deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Prevent deleting super_admin
  if (user.role === 'super_admin') {
    throw new AppError('Cannot delete super admin', 403);
  }

  const callerRole = getRoleSlug(req.user);
  if (callerRole !== 'super_admin') {
    const callerCompanyId = await getTenantCompanyId(req.user);
    if (!callerCompanyId || String(user.company || '') !== String(callerCompanyId)) {
      throw new AppError('Not authorized to delete users from another organization', 403);
    }
  }

  // Also delete associated Employee record if it exists
  const Employee = require('../models/Employee');
  await Employee.deleteMany({ user: user._id });

  await user.deleteOne();

  // Log activity
  logActivity(req.user._id, 'delete', 'settings', 'User', user._id, null, req.ip).catch(console.error);

  res.status(200).json({
    success: true,
    data: {},
    message: 'User and associated employee record deleted successfully',
  });
});

