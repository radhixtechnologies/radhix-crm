const mongoose = require('mongoose');
const Task = require('../models/Task');
const Employee = require('../models/Employee');
const { asyncHandler } = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const buildQuery = require('../utils/buildQuery');
const { filterSuperAdminData, canAccessEmployeeResource } = require('../utils/roleFilter');
const { applyTenantScope } = require('../utils/tenantHelper');

// Helper function to get role slug from user object
const getRoleSlug = (user) => {
  if (!user || !user.role) return null;
  return typeof user.role === 'object' ? user.role.slug : user.role;
};

// Helper function to get standardized category for Task model enum: ['employee', 'admin', 'super_admin']
const getRoleCategory = (user) => {
  const slug = getRoleSlug(user);
  if (!slug) return 'employee';
  if (slug === 'super_admin') return 'super_admin';
  if (slug === 'admin' || slug.endsWith('_admin') || slug.endsWith('_manager')) return 'admin';
  return 'employee';
};

const populateTaskDoc = async (task) => {
  await task.populate({ path: 'assignedTo', select: 'employeeId designation department user', populate: { path: 'user', select: 'name email' } });
  await task.populate('assignedBy', 'name email');
  await task.populate('createdBy', 'name email role');
  await task.populate('approvedBy', 'name email role');
  return task;
};

/**
 * @desc    Get all tasks
 * @route   GET /api/employees/tasks
 * @access  Private
 */
exports.getTasks = asyncHandler(async (req, res) => {
  let { query, options: queryOptions } = buildQuery.buildTaskQuery(req.query);
  if (req.query.includeDeleted === 'true') {
    // Allow Recycle Bin view
  } else if (req.query.archived === 'true') {
    query.isDeleted = { $ne: true };
    query.isArchived = true;
  } else {
    query.isDeleted = { $ne: true };
    query.isArchived = { $ne: true };
  }

  if (['in_progress', 'in-progress'].includes(req.query.status)) {
    query.status = { $in: ['in_progress', 'in-progress'] };
  }

  const roleCategory = getRoleCategory(req.user);

  if (roleCategory === 'employee') {
    const employee = await ensureEmployeeForUser(req.user);
    if (!employee) {
      throw new AppError('Employee record not found. Please contact HR to create your employee profile.', 404);
    }
    query.assignedTo = employee._id;
  } else if (roleCategory === 'admin') {
    const employee = await ensureEmployeeForUser(req.user);
    const dept = employee ? employee.department : req.user.department;

    if (dept) {
      const empFilter = await applyTenantScope({ department: dept, deletedAt: null }, req.user, 'employee');
      const deptEmployees = await Employee.find(empFilter).select('_id');
      const deptEmployeeIds = deptEmployees.map(emp => emp._id);

      query.$or = [
        { assignedTo: { $in: deptEmployeeIds } },
        { createdBy: req.user._id }
      ];
    } else {
      query.$or = [
        { assignedTo: employee ? employee._id : null },
        { createdBy: req.user._id }
      ];
    }

    if (req.query.approvalStatus === 'pending') {
      query.status = 'submitted_for_approval';
    } else if (req.query.view === 'my-tasks' && employee) {
      query.assignedTo = employee._id;
      delete query.$or;
    }
  } else if (roleCategory === 'super_admin') {
    if (req.query.approvalStatus === 'pending') {
      query.roleOfCreator = 'admin';
      query.status = 'submitted_for_approval';
    } else if (req.query.view === 'my-tasks') {
      const employee = await Employee.findOne({ user: req.user._id });
      if (employee) {
        query.assignedTo = employee._id;
      }
    }
  }

  query = await applyTenantScope(query, req.user, 'task');

  let tasks;
  if (req.query.department && (roleCategory === 'admin' || roleCategory === 'super_admin')) {
    const allTasks = await Task.find(query)
      .populate({ path: 'assignedTo', select: 'employeeId designation department user', populate: { path: 'user', select: 'name email' } })
      .populate('assignedBy', 'name email')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .sort(queryOptions.sort)
      .skip(queryOptions.skip)
      .limit(queryOptions.limit)
      .exec();

    const departments = Array.isArray(req.query.department)
      ? req.query.department
      : req.query.department.split(',').map(d => d.trim());

    tasks = allTasks.filter(task => {
      const empDept = task.assignedTo?.department;
      return empDept && departments.includes(empDept);
    });
  } else {
    tasks = await Task.find(query)
      .populate({ path: 'assignedTo', select: 'employeeId designation department user', populate: { path: 'user', select: 'name email' } })
      .populate('assignedBy', 'name email')
      .populate('createdBy', 'name email role')
      .populate('approvedBy', 'name email role')
      .sort(queryOptions.sort)
      .skip(queryOptions.skip)
      .limit(queryOptions.limit)
      .exec();
  }

  if (roleCategory === 'admin') {
    tasks = await filterSuperAdminData(tasks, req.user);
  }

  const total = Array.isArray(tasks) ? tasks.length : await Task.countDocuments(query);

  res.status(200).json({
    success: true,
    count: tasks.length,
    data: tasks,
    meta: {
      page: queryOptions.page,
      limit: queryOptions.limit,
      total,
      pages: Math.ceil(total / queryOptions.limit),
    },
  });
});

/**
 * @desc    Create task
 * @route   POST /api/employees/tasks
 * @access  Private (All roles - employees can create tasks for themselves)
 */
exports.createTask = asyncHandler(async (req, res) => {
  const { assignedTo, title, description, priority, dueDate, department } = req.body;
  const taskData = { title, description, priority, dueDate, department };
  let assignedToId;
  const roleCategory = getRoleCategory(req.user);

  const currentEmployee = await ensureEmployeeForUser(req.user);

  if (roleCategory === 'employee') {
    if (!currentEmployee) {
      throw new AppError('Your employee record was not found. Please contact HR.', 404);
    }
    assignedToId = currentEmployee._id;
  } else {
    if (assignedTo) {
      if (typeof assignedTo === 'string' && assignedTo.match(/^[0-9a-fA-F]{24}$/)) {
        const emp = await Employee.findOne(await applyTenantScope({ _id: assignedTo, deletedAt: null }, req.user, 'employee'));
        if (!emp) throw new AppError('Assigned employee not found', 404);
        assignedToId = emp._id;
      } else {
        const emp = await Employee.findOne(await applyTenantScope({ employeeId: assignedTo, deletedAt: null }, req.user, 'employee'));
        if (!emp) throw new AppError(`Employee with ID '${assignedTo}' not found`, 404);
        assignedToId = emp._id;
      }
    } else {
      if (!currentEmployee) {
        throw new AppError('Your employee record was not found to self-assign this task.', 404);
      }
      assignedToId = currentEmployee._id;
    }
  }

  if (!assignedToId) {
    throw new AppError('Assigned to employee could not be determined. Please specify an assignee.', 400);
  }

  const task = await Task.create({
    ...taskData,
    assignedTo: assignedToId,
    assignedBy: req.user._id,
    createdBy: req.user._id,
    roleOfCreator: roleCategory,
    status: 'created',
  });

  await populateTaskDoc(task);

  res.status(201).json({
    success: true,
    data: task,
    message: 'Task created successfully',
  });
});

/**
 * @desc    Update task
 * @route   PUT /api/employees/tasks/:id
 * @access  Private
 */
exports.updateTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const userCategory = getRoleCategory(req.user);

  if (userCategory === 'employee') {
    const employee = await ensureEmployeeForUser(req.user);
    if (!employee || task.assignedTo.toString() !== employee._id.toString()) {
      throw new AppError('Not authorized to update this task', 403);
    }
    if (['submitted_for_approval', 'rejected_by_admin'].includes(task.status)) {
      throw new AppError('Cannot update task that is already submitted or rejected', 400);
    }
    if (task.status === 'approved_by_admin') {
      const allowedPostApproval = ['in_progress', 'completed', 'notes', 'description', 'progress'];
      const hasDisallowedKey = Object.keys(req.body || {}).some((k) => !allowedPostApproval.includes(k) && k !== 'status');
      if (hasDisallowedKey) {
        throw new AppError('Approved tasks can only be updated in progress or completed', 400);
      }
      if (req.body.status && !['in_progress', 'in-progress', 'completed'].includes(req.body.status)) {
        throw new AppError('Approved tasks can only move to in_progress or completed', 400);
      }
    }
  } else if (userCategory === 'admin') {
    if (task.createdBy.toString() !== req.user._id.toString() && getRoleSlug(req.user) !== 'admin') {
      throw new AppError('Not authorized to update this task', 403);
    }
    if (['submitted_for_approval', 'rejected_by_superadmin'].includes(task.status)) {
      throw new AppError('Cannot update task that is already submitted or rejected', 400);
    }
  } else if (userCategory === 'super_admin') {
    // Super admin has full authority within tenant scope
  }

  // Approvals, creator, assignment and completion metadata belong to their own workflow.
  const editable = ['title', 'description', 'priority', 'dueDate', 'department', 'status'];
  if (Object.keys(req.body).some(key => !editable.includes(key))) {
    throw new AppError('Unsupported task update field', 400);
  }
  if ('status' in req.body && !['in_progress', 'in-progress', 'completed', 'pending'].includes(req.body.status)) {
    throw new AppError('Use the approval workflow to change this status', 400);
  }
  if (['submitted_for_approval', 'rejected_by_admin', 'rejected_by_superadmin'].includes(task.status)) {
    throw new AppError('This task is not editable in its current state', 409);
  }
  if (req.body.title !== undefined && (typeof req.body.title !== 'string' || !req.body.title.trim())) {
    throw new AppError('Task title is required', 400);
  }
  Object.assign(task, req.body);
  if (req.body.status && req.body.status !== 'completed') task.completionDate = null;
  task.updatedAt = new Date();

  if (req.body.status === 'completed' && !task.completionDate) {
    task.completionDate = new Date();
  }

  await task.save();
  await populateTaskDoc(task);

  res.status(200).json({
    success: true,
    data: task,
    message: 'Task updated successfully',
  });
});

/**
 * @desc    Submit task for approval
 * @route   POST /api/employees/tasks/:id/submit
 * @access  Private
 */
exports.submitTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  if (task.createdBy.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to submit this task', 403);
  }

  if (task.status !== 'created') {
    throw new AppError(`Task cannot be submitted. Current status: ${task.status}`, 400);
  }

  if (task.roleOfCreator === 'employee') {
    task.status = 'submitted_for_approval';
  } else if (task.roleOfCreator === 'admin') {
    task.status = 'submitted_for_approval';
  } else if (task.roleOfCreator === 'super_admin') {
    task.status = 'approved_by_superadmin';
    task.approvedBy = req.user._id;
    task.approvalDate = new Date();
  }

  task.submittedAt = new Date();
  task.updatedAt = new Date();
  await task.save();
  await populateTaskDoc(task);

  res.status(200).json({
    success: true,
    data: task,
    message: task.roleOfCreator === 'super_admin'
      ? 'Task auto-approved (Super Admin)'
      : 'Task submitted for approval successfully',
  });
});

/**
 * @desc    Approve task
 * @route   POST /api/employees/tasks/:id/approve
 * @access  Private (Admin, Super Admin)
 */
exports.approveTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const roleCategory = getRoleCategory(req.user);

  if (task.status !== 'submitted_for_approval') {
    throw new AppError(`Task cannot be approved. Current status: ${task.status}`, 400);
  }

  if (task.roleOfCreator === 'employee') {
    if (roleCategory !== 'admin' && roleCategory !== 'super_admin') {
      throw new AppError('Only admin can approve employee tasks', 403);
    }
    if (roleCategory === 'admin') {
      const canAccess = await canAccessEmployeeResource(task.assignedTo, req.user);
      if (!canAccess) {
        throw new AppError('Not authorized to approve this task', 403);
      }
    }
    task.status = 'approved_by_admin';
  } else if (task.roleOfCreator === 'admin') {
    if (roleCategory !== 'super_admin') {
      throw new AppError('Only super admin can approve admin tasks', 403);
    }
    task.status = 'approved_by_superadmin';
  } else {
    throw new AppError('Invalid task for approval', 400);
  }

  task.approvedBy = req.user._id;
  task.approvalDate = new Date();
  task.updatedAt = new Date();
  await task.save();
  await populateTaskDoc(task);

  res.status(200).json({
    success: true,
    data: task,
    message: 'Task approved successfully',
  });
});

/**
 * @desc    Reject task
 * @route   POST /api/employees/tasks/:id/reject
 * @access  Private (Admin, Super Admin)
 */
exports.rejectTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const { rejectionReason } = req.body;
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const roleCategory = getRoleCategory(req.user);

  if (task.status !== 'submitted_for_approval') {
    throw new AppError(`Task cannot be rejected. Current status: ${task.status}`, 400);
  }

  if (task.roleOfCreator === 'employee') {
    if (roleCategory !== 'admin' && roleCategory !== 'super_admin') {
      throw new AppError('Only admin can reject employee tasks', 403);
    }
    if (roleCategory === 'admin') {
      const canAccess = await canAccessEmployeeResource(task.assignedTo, req.user);
      if (!canAccess) {
        throw new AppError('Not authorized to reject this task', 403);
      }
    }
    task.status = 'rejected_by_admin';
  } else if (task.roleOfCreator === 'admin') {
    if (roleCategory !== 'super_admin') {
      throw new AppError('Only super admin can reject admin tasks', 403);
    }
    task.status = 'rejected_by_superadmin';
  } else {
    throw new AppError('Invalid task for rejection', 400);
  }

  task.approvedBy = req.user._id;
  task.approvalDate = new Date();
  task.rejectionReason = rejectionReason || 'No reason provided';
  task.updatedAt = new Date();
  await task.save();
  await populateTaskDoc(task);

  res.status(200).json({
    success: true,
    data: task,
    message: 'Task rejected successfully',
  });
});

/**
 * @desc    Get single task
 * @route   GET /api/employees/tasks/:id
 * @access  Private
 */
exports.getTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'))
    .populate({ path: 'assignedTo', select: 'employeeId designation department user', populate: { path: 'user', select: 'name email' } })
    .populate('assignedBy', 'name email')
    .populate('createdBy', 'name email role')
    .populate('approvedBy', 'name email role');

  if (!task) {
    throw new AppError('Task not found', 404);
  }

  const roleCategory = getRoleCategory(req.user);

  if (roleCategory === 'employee') {
    const employee = await ensureEmployeeForUser(req.user);
    const assignedId = String(task.assignedTo?._id || task.assignedTo || '');
    if (!employee || assignedId !== String(employee._id)) {
      throw new AppError('Not authorized to view this task', 403);
    }
    if (task.roleOfCreator === 'super_admin') {
      throw new AppError('Not authorized to view this task', 403);
    }
  } else if (roleCategory === 'admin') {
    if (task.roleOfCreator === 'super_admin') {
      throw new AppError('Not authorized to view this task', 403);
    }
    if (task.roleOfCreator === 'admin' && String(task.createdBy?._id || task.createdBy) !== String(req.user._id)) {
      throw new AppError('Not authorized to view this task', 403);
    }
  }

  res.status(200).json({
    success: true,
    data: task,
  });
});

/**
 * @desc    Soft-delete task (moves to recycle bin)
 * @route   DELETE /api/employees/tasks/:id
 * @access  Private
 */
exports.deleteTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));
  if (!task) throw new AppError('Task not found', 404);

  const roleCategory = getRoleCategory(req.user);
  const isCreator = String(task.createdBy) === String(req.user._id);
  if (roleCategory === 'employee' && !isCreator) {
    throw new AppError('You can only delete tasks you created', 403);
  }
  if (roleCategory === 'admin' && task.roleOfCreator === 'super_admin') {
    throw new AppError('Not authorized to delete a Super Admin task', 403);
  }

  task.isDeleted = true;
  task.deletedAt = new Date();
  task.deletedBy = req.user._id;
  await task.save();

  res.status(200).json({
    success: true,
    message: `Task "${task.title}" moved to recycle bin`,
    data: task,
  });
});

/**
 * @desc    Archive task
 * @route   POST /api/employees/tasks/:id/archive
 * @access  Private
 */
exports.archiveTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'task'));
  if (!task) throw new AppError('Task not found', 404);

  task.isArchived = true;
  task.archivedAt = new Date();
  await task.save();

  res.status(200).json({
    success: true,
    message: `Task "${task.title}" archived`,
    data: task,
  });
});

/**
 * @desc    Restore archived or deleted task
 * @route   POST /api/employees/tasks/:id/restore
 * @access  Private
 */
exports.restoreTask = asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new AppError('Invalid task id', 400);
  }
  const task = await Task.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'task'));
  if (!task) throw new AppError('Task not found', 404);

  task.isDeleted = false;
  task.deletedAt = null;
  task.deletedBy = null;
  task.isArchived = false;
  task.archivedAt = null;
  await task.save();

  res.status(200).json({
    success: true,
    message: `Task "${task.title}" restored`,
    data: task,
  });
});

