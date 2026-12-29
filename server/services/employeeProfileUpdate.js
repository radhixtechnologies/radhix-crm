const Employee = require('../models/Employee');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { resolveEmployeeRole } = require('../utils/syncEmployeeUserRole');
const { getPhoneValidationError } = require('../utils/validators');

const personal = ['phone', 'alternatePhone', 'dateOfBirth', 'gender', 'avatar'];
const job = ['employeeId', 'department', 'designation', 'salary', 'status', 'employmentType',
  'workLocation', 'joiningDate', 'probationEndDate', 'probationStatus', 'salaryStructure'];
const groups = {
  address: ['street', 'city', 'state', 'zipCode', 'country'],
  emergencyContact: ['name', 'relation', 'phone', 'email', 'address'],
};
const required = ['employeeId', 'designation', 'department', 'joiningDate'];
const invalid = message => new AppError(message, 400);

module.exports = async function updateProfile(employee, account, data, actor, role, manage) {
  const changes = {};
  const own = String(actor._id) === String(account._id);
  if (manage && (data.role || data.department)) {
    if (data.department) changes.department = data.department;
    if (data.role) {
      if (role === 'hrm_admin') throw new AppError('Not authorized to change roles', 403);
      Object.assign(changes, await resolveEmployeeRole(account, data.department, data.role));
    }
    if (changes.role && changes.role !== account.role && role !== 'super_admin' &&
        (own || ['admin', 'hrm_admin'].includes(changes.role))) {
      throw new AppError('Not authorized to assign this role', 403);
    }
  }
  for (const key of ['name', 'email']) {
    if (!Object.hasOwn(data, key)) continue;
    if (!manage || (!own && role !== 'super_admin' && ['admin', 'hrm_admin'].includes(account.role))) {
      throw new AppError('Account changes require administrator access', 403);
    }
    if (typeof data[key] !== 'string' || !data[key].trim()) throw invalid(key + ' is required');
    changes[key] = data[key].trim();
  }
  if (changes.email) {
    changes.email = changes.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.email)) throw invalid('Enter a valid email address');
    if (await User.exists({ email: changes.email, _id: { $ne: account._id } })) {
      throw new AppError('Email already in use', 409);
    }
  }
  for (const key of manage ? [...personal, ...job] : personal) {
    if (!Object.hasOwn(data, key)) continue;
    const value = typeof data[key] === 'string' ? data[key].trim() : data[key];
    if (required.includes(key) && !value) throw invalid(key + ' is required');
    if (key === 'salary' && (value === '' || value == null || !Number.isFinite(Number(value)) || Number(value) < 0)) {
      throw invalid('Enter a valid annual salary');
    }
    if ((key === 'phone' || key === 'alternatePhone') && value) {
      const phoneErr = getPhoneValidationError(value, { label: key === 'phone' ? 'Phone number' : 'Alternate phone' });
      if (phoneErr) throw invalid(phoneErr);
    }
    if (key === 'dateOfBirth' && value && new Date(value) > new Date()) throw invalid('Birth date cannot be in the future');
    employee.set(key, value);
  }
  for (const [group, keys] of Object.entries(groups)) {
    for (const key of keys) {
      if (!Object.hasOwn(data[group] || {}, key)) continue;
      if (group === 'emergencyContact' && key === 'phone' && data[group][key]) {
        const phoneErr = getPhoneValidationError(data[group][key], { label: 'Emergency contact phone' });
        if (phoneErr) throw invalid(phoneErr);
      }
      employee.set(group + '.' + key, data[group][key]);
    }
  }
  if (manage && (Object.hasOwn(data, 'managerCode') || Object.hasOwn(data, 'manager'))) {
    const code = String(data.managerCode || '').trim();
    const byCode = Object.hasOwn(data, 'managerCode');
    const key = byCode ? code : data.manager;
    if (key && typeof key !== 'string') throw invalid('Invalid manager');
    const manager = key && await Employee.findOne({
      ...(byCode ? { employeeId: key } : { _id: key }), deletedAt: null,
    }).select('company manager');
    if (key && (!manager || String(manager.company || '') !== String(employee.company || ''))) {
      throw invalid('Manager employee ID not found in this company');
    }
    const visited = new Set([employee.id]);
    let current = manager;
    while (current) {
      if (visited.has(current.id)) throw invalid('Manager assignment would create a reporting cycle');
      visited.add(current.id);
      current = current.manager && await Employee.findById(current.manager).select('manager');
    }
    employee.manager = manager?._id || null;
  }
  if (manage && data.attendanceSettings) {
    const { shift, gracePeriod } = data.attendanceSettings;
    if (shift !== undefined) employee.set('attendanceSettings.shift', shift);
    if (gracePeriod !== undefined) {
      if (!Number.isInteger(gracePeriod) || gracePeriod < 0) throw invalid('Invalid grace period');
      employee.set('attendanceSettings.gracePeriod', gracePeriod);
    }
  }
  if (employee.isModified('salary')) {
    employee.salaryHistory.push({
      effectiveDate: new Date(), salary: employee.salary, salaryStructure: employee.salaryStructure,
      changedBy: actor._id, reason: data.salaryChangeReason || 'Salary update',
    });
  }
  await employee.validate({ validateModifiedOnly: true });
  const before = {};
  for (const key of Object.keys(changes)) {
    if (changes[key] === account[key]) delete changes[key];
    else before[key] = account[key];
  }
  let updated;
  try {
    if (Object.keys(changes).length) {
      updated = await User.findOneAndUpdate({ _id: account._id, ...before }, { $set: changes },
        { new: true, runValidators: true });
      if (!updated) throw new AppError('Account changed. Reload and try again.', 409);
    }
    if (employee.isModified()) {
      employee.$where = { deletedAt: null, user: account._id };
      await employee.save({ validateModifiedOnly: true });
    }
  } catch (error) {
    // Standalone MongoDB cannot run multi-document transactions.
    if (updated) await User.updateOne({ _id: account._id, ...changes }, { $set: before });
    if (error.code === 11000) throw new AppError(error.keyPattern?.email ? 'Email already in use' : 'Employee ID already exists', 409);
    throw error;
  }
  await employee.populate({ path: 'user', select: 'name email avatar role' });
  return { success: true, data: employee, message: 'Employee updated successfully' };
};
