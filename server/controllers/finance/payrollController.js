const mongoose = require('mongoose');
const Payroll = require('../../models/Payroll');
const Employee = require('../../models/Employee');
const SalaryStructure = require('../../models/SalaryStructure');
const { applyTenantScope } = require('../../utils/tenantHelper');

const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const isPayrollAdmin = (user) => {
  const role = getRoleSlug(user) || '';
  return role === 'super_admin' || role === 'admin' || role === 'hrm_admin' || role === 'finance_admin';
};

exports.getPayrolls = async (req, res) => {
  try {
    const filter = {};
    if (req.query.month) filter.month = Number(req.query.month);
    if (req.query.year) filter.year = Number(req.query.year);
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      filter.employee = ownEmp ? ownEmp._id : new mongoose.Types.ObjectId();
    }
    const scopedFilter = await applyTenantScope(filter, req.user, 'attendance');

    const payrolls = await Payroll.find(scopedFilter)
      .populate({
        path: 'employee',
        populate: { path: 'user', select: 'name email avatar' }
      })
      .sort({ year: -1, month: -1, createdAt: -1 });

    res.json({ success: true, data: payrolls });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

exports.getPayroll = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payroll id' });
    }
    const payroll = await Payroll.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'))
      .populate({
        path: 'employee',
        populate: { path: 'user', select: 'name email avatar' }
      });
    if (!payroll) return res.status(404).json({ success: false, message: 'Payroll not found' });
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      if (!ownEmp || String(payroll.employee?._id || payroll.employee) !== String(ownEmp._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this payroll record' });
      }
    }
    res.json({ success: true, data: payroll });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};
exports.generatePayroll = async (req, res) => {
  try {
    if (!isPayrollAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to generate payroll' });
    }
    const month = Number(req.body.month || new Date().getMonth() + 1);
    const year = Number(req.body.year || new Date().getFullYear());
    if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1000 || year > 9999) {
      return res.status(400).json({ success: false, message: 'Invalid payroll period' });
    }
    const empFilter = req.body.employee
      ? { _id: req.body.employee, deletedAt: null }
      : { status: 'active', deletedAt: null };
    if (req.body.employee && !mongoose.isValidObjectId(req.body.employee)) {
      return res.status(400).json({ success: false, message: 'Invalid employee id' });
    }
    const sumComponent = (val) => {
      if (val === null || val === undefined) return 0;
      if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
      if (typeof val === 'object') {
        return Object.values(val).reduce((acc, item) => acc + (Number(item) || 0), 0);
      }
      const n = Number(val);
      return Number.isFinite(n) ? n : 0;
    };
    const employees = await Employee.find(await applyTenantScope(empFilter, req.user, 'employee'));
    const records = [];
    let skippedPaid = 0;
    for (const employee of employees) {
      const structure = await SalaryStructure.findOne({ employee: employee._id, isActive: true }).sort({ effectiveFrom: -1 });
      const useSubmittedValues = Boolean(req.body.employee) && req.body.basicSalary !== undefined;
      const basicSalary = useSubmittedValues ? Number(req.body.basicSalary) : Number(structure?.basic || employee.salaryStructure?.basic || employee.salary || 0);
      const allowances = useSubmittedValues
        ? sumComponent(req.body.allowances)
        : sumComponent(structure?.allowances !== undefined ? structure.allowances : employee.salaryStructure?.hra);
      const baseDeductions = useSubmittedValues
        ? sumComponent(req.body.deductions)
        : sumComponent(structure?.deductions !== undefined ? structure.deductions : (employee.salaryStructure?.pf || 0) + (employee.salaryStructure?.esi || 0) + (employee.salaryStructure?.tds || 0));
      const { applyActiveLoanEmi } = require('../../utils/ecosystemHooks');
      const maxEmiRoom = Math.max(0, basicSalary + allowances - baseDeductions);
      const loanEmi = maxEmiRoom > 0
        ? await applyActiveLoanEmi({ companyId: employee.company, employeeId: employee._id }).catch(() => 0)
        : 0;
      const deductions = Math.min(basicSalary + allowances, baseDeductions + loanEmi);
      if (![basicSalary, allowances, deductions].every(n => Number.isFinite(n) && n >= 0) || deductions > basicSalary + allowances) {
        return res.status(400).json({ success: false, message: 'Check payroll amounts for ' + employee.employeeId });
      }
      try {
        records.push(await Payroll.findOneAndUpdate({ employee: employee._id, month, year, status: { $ne: 'paid' } }, { employee: employee._id, month, year, basicSalary, grossSalary: basicSalary + allowances, deductions, netSalary: basicSalary + allowances - deductions, status: 'processed' }, { upsert: true, new: true, runValidators: true }));
      } catch (error) {
        if (error.code !== 11000 || !await Payroll.exists({ employee: employee._id, month, year, status: 'paid' })) throw error;
        skippedPaid++;
      }
    }
    if (skippedPaid && !records.length) return res.status(409).json({ success: false, message: 'Payroll already paid for this period.' });
    res.status(201).json({ success: true, data: records, skippedPaid });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.updatePayroll = async (req, res) => {
  try {
    if (!isPayrollAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Not authorized to update payroll' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payroll id' });
    }
    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.employee;
    const updated = await Payroll.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'),
      updates,
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Payroll not found' });
    res.json({ success: true, data: updated });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.generatePDF = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payroll id' });
    }
    const payroll = await Payroll.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance')).populate('employee');
    if (!payroll) return res.status(404).json({ success: false, message: 'Payroll not found' });
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      if (!ownEmp || String(payroll.employee?._id || payroll.employee) !== String(ownEmp._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to generate PDF for this payroll record' });
      }
    }
    const pdf = require('../../utils/pdfGenerator');
    const result = await pdf.generatePayrollPDF(payroll, payroll.employee);
    res.json({ success: true, data: result });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.downloadPayslip = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payroll id' });
    }
    const payroll = await Payroll.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance')).populate('employee');
    if (!payroll) return res.status(404).json({ success: false, message: 'Payroll not found' });
    if (!isPayrollAdmin(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
      if (!ownEmp || String(payroll.employee?._id || payroll.employee) !== String(ownEmp._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to download this payslip' });
      }
    }
    const pdf = require('../../utils/pdfGenerator');
    const result = await pdf.generatePayrollPDF(payroll, payroll.employee);
    res.redirect(result.url);
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};