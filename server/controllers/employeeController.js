const { removeTenantUploadByUrl } = require('../utils/tenantStorage');
const Employee = require('../models/Employee');
const employeeService = require('../services/employeeService');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const { asyncHandler } = require('../utils/asyncHandler');
const leaveController = require('./leaveController');
const taskController = require('./taskController');
const attendanceController = require('./attendanceController');

const getUser = (req) => req.user;

exports.getEmployees = asyncHandler(async (req, res) => {
  const result = await employeeService.getEmployees(req.query, req.query, getUser(req));
  res.json(result);
});

exports.getMyEmployeeProfile = asyncHandler(async (req, res) => {
  const employee = await ensureEmployeeForUser(req.user);
  if (!employee) {
    return res.status(404).json({
      success: false,
      message: 'Employee record not found',
    });
  }
  await employee.populate([
    { path: 'user', select: 'name email avatar role department' },
    {
      path: 'manager',
      select: 'employeeId user department designation',
      populate: { path: 'user', select: 'name email avatar' },
    },
  ]);
  res.json({ success: true, data: employee });
});

exports.getEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.getEmployeeById(req.params.id, {}, getUser(req));
  res.json(result);
});

exports.createEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.createEmployee(req.body, getUser(req));
  res.status(201).json(result);
});

exports.updateEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.updateEmployee(req.params.id, req.body, getUser(req));
  res.json(result);
});

exports.deleteEmployee = asyncHandler(async (req, res) => {
  const result = await employeeService.deleteEmployee(req.params.id, getUser(req));
  res.json(result);
});

exports.addDocument = asyncHandler(async (req, res) => {
  const document = {
    ...req.body,
    url: req.file ? req.file.publicUrl : req.body.url,
  };
  let result;
  try {
    result = await employeeService.addDocument(req.params.id, document, getUser(req));
  } catch (error) {
    if (req.file?.publicUrl) {
      await removeTenantUploadByUrl(req.file.publicUrl, req.user.company?._id || req.user.company);
    }
    throw error;
  }
  res.json(result);
});

exports.deleteDocument = asyncHandler(async (req, res) => {
  const employee = await Employee.findById(req.params.id).select('documents');
  const document = employee?.documents.id(req.params.docId);
  const documentUrl = document?.url;
  const result = await employeeService.removeDocument(req.params.id, req.params.docId, getUser(req));
  if (documentUrl) {
    await removeTenantUploadByUrl(documentUrl, req.user.company?._id || req.user.company);
  }
  res.json(result);
});

exports.addSkill = asyncHandler(async (req, res) => {
  const result = await employeeService.addSkill(req.params.id, req.body, getUser(req));
  res.json(result);
});

exports.updateSkill = asyncHandler(async (req, res) => {
  const result = await employeeService.updateSkill(req.params.id, req.params.skillId, req.body, getUser(req));
  res.json(result);
});

exports.deleteSkill = asyncHandler(async (req, res) => {
  const result = await employeeService.removeSkill(req.params.id, req.params.skillId, getUser(req));
  res.json(result);
});

exports.uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'Avatar file is required' });
  }

  const { applyTenantScope } = require('../utils/tenantHelper');
  const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'employee');
  const previousEmployee = await Employee.findOne(scoped).select('avatar user');
  const avatar = req.file.publicUrl;
  const roleSlug = typeof req.user.role === 'object' ? req.user.role?.slug : req.user.role;
  const isPrivileged = ['super_admin', 'admin', 'hrm_admin'].includes(roleSlug) || /_admin$/.test(roleSlug || '');
  if (!previousEmployee || (!isPrivileged && String(previousEmployee.user) !== String(req.user._id))) {
    await removeTenantUploadByUrl(avatar, req.user.company?._id || req.user.company);
    return res.status(previousEmployee ? 403 : 404).json({ success: false, message: previousEmployee ? 'Access denied' : 'Employee not found' });
  }
  const employee = await Employee.findOneAndUpdate(
    scoped,
    { avatar },
    { new: true }
  ).populate('user', 'name email avatar role');

  if (!employee) {
    await removeTenantUploadByUrl(avatar, req.user.company?._id || req.user.company);
    return res.status(404).json({ success: false, message: 'Employee not found' });
  }
  if (previousEmployee?.avatar && previousEmployee.avatar !== avatar) {
    await removeTenantUploadByUrl(previousEmployee.avatar, req.user.company?._id || req.user.company);
  }

  res.json({ success: true, data: employee, message: 'Avatar uploaded successfully' });
});

exports.checkIn = asyncHandler(async (req, res) => {
  return attendanceController.checkIn(req, res, (error) => { throw error; });
});

exports.checkOut = asyncHandler(async (req, res) => {
  return attendanceController.checkOut(req, res, (error) => { throw error; });
});

exports.getAttendance = asyncHandler(async (req, res) => {
  return attendanceController.getAttendance(req, res, (error) => { throw error; });
});

exports.createLeave = leaveController.createLeave;
exports.getLeaves = leaveController.getLeaves;
exports.getLeave = leaveController.getLeave;
exports.updateLeave = leaveController.updateLeave;
exports.getTasks = taskController.getTasks;
exports.getTask = taskController.getTask;
exports.createTask = taskController.createTask;
exports.updateTask = taskController.updateTask;
exports.deleteTask = taskController.deleteTask;
exports.archiveTask = taskController.archiveTask;
exports.restoreTask = taskController.restoreTask;
exports.submitTask = taskController.submitTask;
exports.approveTask = taskController.approveTask;
exports.rejectTask = taskController.rejectTask;
