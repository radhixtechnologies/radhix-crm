const mongoose = require('mongoose');
const SalaryStructure = require('../../models/SalaryStructure');
const Employee = require('../../models/Employee');
const { applyTenantScope } = require('../../utils/tenantHelper');

const fail = (res, e) => res.status(500).json({ success: false, message: e.message });
const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const isPayrollAdmin = (user) => {
  const role = getRoleSlug(user) || '';
  return role === 'super_admin' || role === 'admin' || role === 'hrm_admin' || role === 'finance_admin';
};
const populateEmployee = { path: 'employee', populate: { path: 'user', select: 'name email' } };

exports.getSalaryStructures = async (req, res) => {
  try {
    let filter = { isActive: true };
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      filter.employee = ownEmp ? ownEmp._id : new mongoose.Types.ObjectId();
    }
    filter = await applyTenantScope(filter, req.user, 'attendance');
    res.json({ success: true, data: await SalaryStructure.find(filter).populate(populateEmployee) });
  } catch (e) { fail(res, e); }
};
exports.getSalaryStructure = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid salary structure id' });
    const structure = await SalaryStructure.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance')).populate(populateEmployee);
    if (!structure) return res.status(404).json({ success: false, message: 'Salary structure not found' });
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      if (!ownEmp || String(structure.employee?._id || structure.employee) !== String(ownEmp._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized' });
      }
    }
    res.json({ success: true, data: structure });
  } catch (e) { fail(res, e); }
};
exports.getSalaryStructureByEmployee = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.employeeId)) return res.status(400).json({ success: false, message: 'Invalid employee id' });
    const emp = await Employee.findOne(await applyTenantScope({ _id: req.params.employeeId, deletedAt: null }, req.user, 'employee')).select('_id user');
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
    if (!isPayrollAdmin(req.user) && String(emp.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }
    res.json({ success: true, data: await SalaryStructure.findOne({ employee: emp._id, isActive: true }).sort({ effectiveFrom: -1 }) });
  } catch (e) { fail(res, e); }
};
exports.createSalaryStructure = async (req, res) => {
  try {
    if (!isPayrollAdmin(req.user)) return res.status(403).json({ success: false, message: 'Not authorized' });
    if (!mongoose.isValidObjectId(req.body.employee)) return res.status(400).json({ success: false, message: 'Valid employee id is required' });
    const emp = await Employee.findOne(await applyTenantScope({ _id: req.body.employee, deletedAt: null }, req.user, 'employee'));
    if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
    const payload = { ...(req.body || {}) };
    delete payload._id;
    const basic = Number(payload.basic ?? payload.basicSalary ?? 0);
    const allowances = Number(payload.allowances || 0);
    const deductions = Number(payload.deductions || 0);
    const grossSalary = basic + allowances;
    res.status(201).json({ success: true, data: await SalaryStructure.create({ ...payload, employee: emp._id, basic, allowances, deductions, grossSalary, annualCTC: grossSalary * 12 }) });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.updateSalaryStructure = async (req, res) => {
  try {
    if (!isPayrollAdmin(req.user)) return res.status(403).json({ success: false, message: 'Not authorized' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid salary structure id' });
    const structure = await SalaryStructure.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'));
    if (!structure) return res.status(404).json({ success: false, message: 'Salary structure not found' });

    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.employee;
    const basic = Number(updates.basic ?? updates.basicSalary ?? structure.basic ?? 0);
    const allowances = Number(updates.allowances ?? structure.allowances ?? 0);
    const deductions = Number(updates.deductions ?? structure.deductions ?? 0);
    Object.assign(structure, updates, {
      basic,
      allowances,
      deductions,
      grossSalary: basic + allowances,
      annualCTC: (basic + allowances) * 12,
    });
    await structure.save();
    res.json({ success: true, data: structure });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};
exports.deleteSalaryStructure = async (req, res) => {
  try {
    if (!isPayrollAdmin(req.user)) return res.status(403).json({ success: false, message: 'Not authorized' });
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid salary structure id' });
    const structure = await SalaryStructure.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'),
      { isActive: false },
      { new: true }
    );
    if (!structure) return res.status(404).json({ success: false, message: 'Salary structure not found' });
    res.json({ success: true, data: structure });
  } catch (e) { fail(res, e); }
};