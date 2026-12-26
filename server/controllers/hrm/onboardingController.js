const mongoose = require('mongoose');
const OnboardingTask = require('../../models/OnboardingTask');
const Employee = require('../../models/Employee');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

exports.getOnboardingTasks = async (req, res) => {
  try {
    const empId = req.params.employeeId || req.query.employee;
    const base = empId && mongoose.isValidObjectId(empId) ? { employee: empId } : {};
    const query = await applyTenantScope(base, req.user, 'default');
    const tasks = await OnboardingTask.find(query).sort({ dueDate: 1, createdAt: 1 });
    res.json({ success: true, data: tasks });
  } catch (e) {
    fail(res, e);
  }
};

exports.createOnboardingTasks = async (req, res) => {
  try {
    const companyId = (await getTenantCompanyId(req.user)) || null;
    const rawTasks = Array.isArray(req.body.tasks) ? req.body.tasks : [req.body];
    const tasks = rawTasks.map((task) => ({
      ...task,
      employee: task.employee || req.params.employeeId,
      company: companyId,
    }));
    const created = await OnboardingTask.insertMany(tasks);
    res.status(201).json({ success: true, data: created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.updateOnboardingTask = async (req, res) => {
  try {
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = { ...req.body };
    delete updates.company;
    if (updates.status === 'completed' && !updates.completedAt) {
      updates.completedAt = new Date();
    }
    const updated = await OnboardingTask.findOneAndUpdate(query, updates, { new: true, runValidators: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Onboarding task not found' });
    res.json({ success: true, data: updated });
  } catch (e) {
    fail(res, e);
  }
};

exports.completeOnboarding = async (req, res) => {
  try {
    const query = await applyTenantScope(
      { employee: req.params.employeeId, status: { $ne: 'completed' } },
      req.user,
      'default'
    );
    await OnboardingTask.updateMany(query, { status: 'completed', completedAt: new Date() });
    res.json({ success: true, message: 'Onboarding completed' });
  } catch (e) {
    fail(res, e);
  }
};

exports.getNewHireChecklist = async (req, res) => {
  try {
    const empId = req.params.employeeId;
    if (!mongoose.isValidObjectId(empId)) {
      return res.status(400).json({ success: false, message: 'Invalid employee id' });
    }
    const empQuery = await applyTenantScope({ _id: empId, deletedAt: null }, req.user, 'employee');
    const employee = await Employee.findOne(empQuery).populate('user', 'name email').lean();
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    const taskQuery = await applyTenantScope({ employee: empId }, req.user, 'default');
    const tasks = await OnboardingTask.find(taskQuery).sort({ dueDate: 1, createdAt: 1 }).lean();
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === 'completed').length;
    res.json({
      success: true,
      data: {
        employee,
        tasks,
        progress: {
          total,
          completed,
          percentage: total > 0 ? Math.round((completed / total) * 100) : 0,
        },
      },
    });
  } catch (e) {
    fail(res, e);
  }
};
