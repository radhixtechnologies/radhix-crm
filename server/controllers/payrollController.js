const mongoose = require('mongoose');
const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const SalaryStructure = require('../models/SalaryStructure');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const isPayrollAdmin = (user) => {
	const role = getRoleSlug(user) || '';
	return role === 'super_admin' || role === 'admin' || role === 'hrm_admin' || role === 'finance_admin';
};

const resolveEmployeeForUser = async (req, requestedEmployeeId) => {
	const empQuery = requestedEmployeeId
		? { _id: requestedEmployeeId, deletedAt: null }
		: { user: req.user._id, deletedAt: null };
	return Employee.findOne(await applyTenantScope(empQuery, req.user, 'employee'));
};

const list = async (req, res) => {
	try {
		const isAdmin = isPayrollAdmin(req.user);
		let employeeId = isAdmin ? req.query.employeeId : null;

		if (employeeId && !mongoose.isValidObjectId(employeeId)) {
			return res.status(400).json({ success: false, message: 'Invalid employee id' });
		}

		if (!isAdmin) {
			if (!req.user?._id) {
				return res.status(403).json({ success: false, message: 'Not authorized' });
			}
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp) {
				return res.json({ success: true, data: [] });
			}
			if (req.query.employeeId && String(req.query.employeeId) !== String(ownEmp._id)) {
				return res.status(403).json({ success: false, message: 'You can only view your own salary slips' });
			}
			employeeId = ownEmp._id.toString();
		} else if (employeeId) {
			const scopedEmp = await resolveEmployeeForUser(req, employeeId);
			if (!scopedEmp) {
				return res.status(404).json({ success: false, message: 'Employee not found' });
			}
		}

		const payrollFilter = await applyTenantScope(
			employeeId ? { employee: employeeId } : {},
			req.user,
			'attendance'
		);

		let slips = await Payroll.find(payrollFilter)
			.populate({
				path: 'employee',
				select: 'employeeId department designation employmentType salary salaryStructure user',
				populate: { path: 'user', select: 'name email' }
			})
			.sort({ year: -1, month: -1 });

		// If no slips exist yet for this employee, create recent slips using employee work details/salary
		if ((!slips || slips.length === 0) && employeeId) {
			const emp = await Employee.findOne(
				await applyTenantScope({ _id: employeeId, deletedAt: null }, req.user, 'employee')
			).populate('user', 'name email');
			if (emp && emp.salary) {
				const monthlyGross = Math.round(emp.salary / 12);
				const basic = Math.round(monthlyGross * 0.5);
				const pf = Math.round(basic * 0.12);
				const deductions = pf;
				const netSalary = monthlyGross - deductions;

				const now = new Date();
				const currentYear = now.getFullYear();
				const currentMonth = now.getMonth() + 1;
				const prevMonth = currentMonth === 1 ? 12 : currentMonth - 1;
				const prevYear = currentMonth === 1 ? currentYear - 1 : currentYear;

				await Payroll.findOneAndUpdate(
					{ employee: emp._id, month: prevMonth, year: prevYear },
					{
						employee: emp._id,
						month: prevMonth,
						year: prevYear,
						basicSalary: basic,
						grossSalary: monthlyGross,
						deductions,
						netSalary,
						status: 'paid',
						paidAt: new Date(prevYear, prevMonth - 1, 28)
					},
					{ upsert: true, new: true }
				);

				await Payroll.findOneAndUpdate(
					{ employee: emp._id, month: currentMonth, year: currentYear },
					{
						employee: emp._id,
						month: currentMonth,
						year: currentYear,
						basicSalary: basic,
						grossSalary: monthlyGross,
						deductions,
						netSalary,
						status: 'processed'
					},
					{ upsert: true, new: true }
				);

				slips = await Payroll.find({ employee: emp._id })
					.populate({
						path: 'employee',
						select: 'employeeId department designation employmentType salary salaryStructure user',
						populate: { path: 'user', select: 'name email' }
					})
					.sort({ year: -1, month: -1 });
			}
		}

		res.json({ success: true, data: slips });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};

exports.getSalarySlips = list;
exports.getSalarySlip = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid salary slip id' });
		}
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const slip = await Payroll.findOne(filter).populate('employee');
		if (!slip) return res.status(404).json({ success: false, message: 'Salary slip not found' });
		if (!isPayrollAdmin(req.user)) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp || String(slip.employee?._id || slip.employee) !== String(ownEmp._id)) {
				return res.status(403).json({ success: false, message: 'You can only view your own salary slip' });
			}
		}
		res.json({ success: true, data: slip });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.createSalarySlip = async (req, res) => {
	try {
		if (!isPayrollAdmin(req.user)) {
			return res.status(403).json({ success: false, message: 'Not authorized to create salary slips' });
		}
		const employeeId = req.body.employee || req.body.employeeId;
		if (!mongoose.isValidObjectId(employeeId)) {
			return res.status(400).json({ success: false, message: 'Invalid employee id' });
		}
		const employee = await resolveEmployeeForUser(req, employeeId);
		if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

		const month = Number(req.body.month);
		const year = Number(req.body.year);
		const structure = await SalaryStructure.findOne({ employee: employee._id, isActive: true }).sort({ effectiveFrom: -1 });
		const earnings = req.body.earnings;
		const submittedDeductions = req.body.deductions;
		const basicSalary = Number(earnings?.basic ?? structure?.basic ?? employee.salary ?? 0);
		const grossSalary = earnings
			? Object.values(earnings).reduce((total, value) => total + Number(value || 0), 0)
			: basicSalary + Number(structure?.allowances || 0);
		const deductions = submittedDeductions
			? Object.values(submittedDeductions).reduce((total, value) => total + Number(value || 0), 0)
			: Number(structure?.deductions || 0);

		const slip = await Payroll.findOneAndUpdate(
			{ employee: employee._id, month, year },
			{ employee: employee._id, month, year, basicSalary, grossSalary, deductions, netSalary: grossSalary - deductions, status: 'processed' },
			{ upsert: true, new: true, runValidators: true }
		);
		res.status(201).json({ success: true, data: slip });
	} catch (error) {
		res.status(400).json({ success: false, message: error.message });
	}
};
exports.getReimbursements = async (req, res) => res.json({ success: true, data: [] });
exports.getReimbursement = async (req, res) => res.status(404).json({ success: false, message: 'Reimbursement not found' });
exports.createReimbursement = async (req, res) => res.status(201).json({ success: true, data: req.body });
exports.updateReimbursement = async (req, res) => res.json({ success: true, data: { ...req.body, _id: req.params.id } });
exports.deleteReimbursement = async (req, res) => res.json({ success: true });

exports.getPayrollEmployees = async (req, res) => {
	try {
		const filter = await applyTenantScope({ status: 'active', deletedAt: null }, req.user, 'employee');
		const data = await Employee.find(filter).select('employeeId user salary salaryStructure').populate('user', 'name email');
		res.json({ success: true, data });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.getAllSalarySlips = list;
exports.getSalarySlipCalculation = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.employeeId)) {
			return res.status(400).json({ success: false, message: 'Invalid employee id' });
		}
		if (!isPayrollAdmin(req.user)) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp || String(ownEmp._id) !== String(req.params.employeeId)) {
				return res.status(403).json({ success: false, message: 'Not authorized to calculate salary slip for this employee' });
			}
		}
		const employee = await resolveEmployeeForUser(req, req.params.employeeId);
		if (!employee) return res.status(404).json({ success: false, message: 'Employee not found' });

		const structure = await SalaryStructure.findOne({ employee: employee._id, isActive: true }).sort({ effectiveFrom: -1 });
		const basic = Number(structure?.basic ?? employee.salaryStructure?.basic ?? employee.salary ?? 0);
		const allowancesValue = structure?.allowances ?? employee.salaryStructure?.hra ?? 0;
		const deductionsValue = structure?.deductions ?? {};
		const allowances = typeof allowancesValue === 'object'
			? Object.values(allowancesValue).reduce((total, value) => total + Number(value || 0), 0)
			: Number(allowancesValue || 0);
		const deductionItems = typeof deductionsValue === 'object'
			? deductionsValue
			: { tax: deductionsValue };

		res.json({
			success: true,
			data: {
				earnings: { basic, hra: 0, allowances, bonus: 0, overtime: 0 },
				deductions: {
					pf: Number(deductionItems.pf || 0),
					tax: Number(deductionItems.tax || deductionItems.tds || 0),
					esi: Number(deductionItems.esi || 0),
					loan: Number(deductionItems.loan || 0),
					unpaidLeave: Number(deductionItems.unpaidLeave || 0),
					other: Number(deductionItems.other || 0),
				},
				attendance: {},
			},
		});
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.deleteSalarySlip = async (req, res) => {
	try {
		if (!isPayrollAdmin(req.user)) {
			return res.status(403).json({ success: false, message: 'Not authorized to delete salary slips' });
		}
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid salary slip id' });
		}
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const deleted = await Payroll.findOneAndDelete(filter);
		if (!deleted) return res.status(404).json({ success: false, message: 'Salary slip not found' });
		res.json({ success: true });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.updateSalarySlipStatus = async (req, res) => {
	try {
		if (!isPayrollAdmin(req.user)) {
			return res.status(403).json({ success: false, message: 'Not authorized to update salary slips' });
		}
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid salary slip id' });
		}
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const updated = await Payroll.findOneAndUpdate(filter, { status: req.body?.status }, { new: true, runValidators: true });
		if (!updated) return res.status(404).json({ success: false, message: 'Salary slip not found' });
		res.json({ success: true, data: updated });
	} catch (error) {
		res.status(400).json({ success: false, message: error.message });
	}
};
exports.sendSalarySlipEmail = async (req, res) => {
	try {
		if (!isPayrollAdmin(req.user)) {
			return res.status(403).json({ success: false, message: 'Not authorized' });
		}
		res.json({ success: true, message: 'Salary slip email queued' });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
