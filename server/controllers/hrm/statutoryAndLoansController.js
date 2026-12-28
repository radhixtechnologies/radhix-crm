const mongoose = require('mongoose');
const Employee = require('../../models/Employee');
const Payroll = require('../../models/Payroll');
const EmployeeLoan = require('../../models/EmployeeLoan');
const ShiftRoster = require('../../models/ShiftRoster');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const computeStatutoryDeductions = ({ basicSalary = 0, grossSalary = 0 }) => {
  const basic = Math.max(0, Number(basicSalary) || 0);
  const gross = Math.max(basic, Number(grossSalary) || 0);
  const pfWage = Math.min(basic, 15000);
  const employeePf = Math.round(pfWage * 0.12);
  const employerPf = Math.round(pfWage * 0.12);
  const esiEligible = gross > 0 && gross <= 21000;
  const employeeEsi = esiEligible ? Math.ceil(gross * 0.0075) : 0;
  const employerEsi = esiEligible ? Math.ceil(gross * 0.0325) : 0;
  const professionalTax = gross > 10000 ? 200 : gross > 7500 ? 175 : 0;
  return {
    pfWage,
    employeePf,
    employerPf,
    esiEligible,
    employeeEsi,
    employerEsi,
    professionalTax,
    totalEmployeeStatutory: employeePf + employeeEsi + professionalTax,
    totalEmployerStatutory: employerPf + employerEsi,
  };
};

exports.computeStatutoryDeductions = computeStatutoryDeductions;

const escapeCsv = (val) => {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const empScope = await applyTenantScope({ deletedAt: null }, req.user, 'employee');
    const employees = await Employee.find(empScope).select('_id employeeId user').populate('user', 'name email').lean();
    const empIds = employees.map((e) => e._id);
    const now = new Date();
    const month = Number(req.query.month) || (now.getMonth() + 1);
    const year = Number(req.query.year) || now.getFullYear();

    const [payrolls, loans, shifts] = await Promise.all([
      empIds.length
        ? Payroll.find({ employee: { $in: empIds }, month, year })
            .populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name' } })
            .lean()
        : [],
      EmployeeLoan.find(scope).sort({ createdAt: -1 }).limit(150).lean(),
      ShiftRoster.find(scope).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const statutoryRows = payrolls.map((p) => {
      const calc = computeStatutoryDeductions({ basicSalary: p.basicSalary, grossSalary: p.grossSalary });
      return {
        _id: p._id,
        employeeCode: p.employee?.employeeId || 'EMP',
        employeeName: p.employee?.user?.name || 'Employee',
        basicSalary: p.basicSalary || 0,
        grossSalary: p.grossSalary || 0,
        netSalary: p.netSalary || 0,
        ...calc,
      };
    });

    const summary = statutoryRows.reduce(
      (acc, r) => {
        acc.totalPf += r.employeePf + r.employerPf;
        acc.totalEsi += r.employeeEsi + r.employerEsi;
        acc.totalPt += r.professionalTax;
        acc.headcount += 1;
        return acc;
      },
      { headcount: 0, totalPf: 0, totalEsi: 0, totalPt: 0 }
    );

    res.json({ success: true, data: { month, year, summary, statutoryRows, loans, shifts, employees } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.exportPfEcrCsv = async (req, res) => {
  try {
    const empScope = await applyTenantScope({ deletedAt: null }, req.user, 'employee');
    const employees = await Employee.find(empScope).select('_id employeeId user').populate('user', 'name').lean();
    const empIds = employees.map((e) => e._id);
    const now = new Date();
    const month = Number(req.query.month) || (now.getMonth() + 1);
    const year = Number(req.query.year) || now.getFullYear();

    const payrolls = empIds.length
      ? await Payroll.find({ employee: { $in: empIds }, month, year })
          .populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name' } })
          .lean()
      : [];

    const header = ['Employee ID', 'Name', 'Gross Salary', 'EPF Wage (Capped 15000)', 'Employee PF (12%)', 'Employer PF (12%)', 'Employee ESI', 'Employer ESI', 'Professional Tax'];
    const lines = [
      header.map(escapeCsv).join(','),
      ...payrolls.map((p) => {
        const c = computeStatutoryDeductions({ basicSalary: p.basicSalary, grossSalary: p.grossSalary });
        return [
          p.employee?.employeeId || 'EMP',
          p.employee?.user?.name || 'Employee',
          p.grossSalary || 0,
          c.pfWage,
          c.employeePf,
          c.employerPf,
          c.employeeEsi,
          c.employerEsi,
          c.professionalTax,
        ].map(escapeCsv).join(',');
      }),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="PF_ESI_ECR_${year}-${String(month).padStart(2, '0')}.csv"`);
    res.send(lines.join('\r\n'));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createLoan = async (req, res) => {
  try {
    const { employeeName, employeeId = null, loanType = 'salary_advance', principalAmount, monthlyEmi, notes = '' } = req.body || {};
    const principal = Math.max(0, Number(principalAmount) || 0);
    const emi = Math.max(0, Number(monthlyEmi) || principal);
    if (!employeeName || principal <= 0 || emi <= 0) {
      return res.status(400).json({ success: false, message: 'Employee name, principal amount, and monthly EMI are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await EmployeeLoan.create({
      company: companyId || null,
      employee: employeeId && mongoose.isValidObjectId(employeeId) ? employeeId : null,
      employeeName: String(employeeName).trim(),
      loanType,
      principalAmount: principal,
      remainingBalance: principal,
      monthlyEmi: emi,
      totalEmis: Math.max(1, Math.ceil(principal / emi)),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Loan / advance recorded!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deductLoanEmi = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const loan = await EmployeeLoan.findOne(scoped);
    if (!loan) return res.status(404).json({ success: false, message: 'Loan record not found.' });
    if (loan.status === 'closed') return res.status(400).json({ success: false, message: 'Loan is already closed.' });

    const deduction = Math.min(loan.remainingBalance, Number(req.body?.amount) || loan.monthlyEmi);
    loan.remainingBalance = Math.max(0, Math.round((loan.remainingBalance - deduction) * 100) / 100);
    loan.paidEmis += 1;
    if (loan.remainingBalance <= 0) loan.status = 'closed';
    await loan.save();

    res.json({ success: true, message: `EMI of ₹${deduction.toLocaleString('en-IN')} deducted!`, data: loan });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteLoan = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await EmployeeLoan.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Loan not found.' });
    res.json({ success: true, message: 'Loan removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createShift = async (req, res) => {
  try {
    const { name, code, startTime = '09:30', endTime = '18:30', graceMinutes = 15, halfDayHours = 4.5, weekOffDays = ['Sunday'], overtimeMultiplier = 1.5 } = req.body || {};
    if (!name || !code) return res.status(400).json({ success: false, message: 'Shift name and code are required.' });
    const companyId = await getTenantCompanyId(req.user);
    const days = Array.isArray(weekOffDays)
      ? weekOffDays
      : String(weekOffDays || 'Sunday').split(',').map((d) => d.trim()).filter(Boolean);
    const doc = await ShiftRoster.create({
      company: companyId || null,
      name: String(name).trim(),
      code: String(code).trim().toUpperCase(),
      startTime,
      endTime,
      graceMinutes: Number(graceMinutes) || 0,
      halfDayHours: Number(halfDayHours) || 4.5,
      weekOffDays: days.length ? days : ['Sunday'],
      overtimeMultiplier: Number(overtimeMultiplier) || 1.5,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Shift roster created!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteShift = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await ShiftRoster.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Shift not found.' });
    res.json({ success: true, message: 'Shift deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
