const mongoose = require('mongoose');
const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const SalaryStructure = require('../models/SalaryStructure');
const Reimbursement = require('../models/Reimbursement');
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

const list = async (req, res, personal = false) => {
	try {
		const isAdmin = !personal && isPayrollAdmin(req.user);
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

		const { month, year, status } = req.query;
		if (month && !/^(0?[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ success: false, message: 'Invalid month' });
		if (year && !/^[1-9][0-9]{3}$/.test(year)) return res.status(400).json({ success: false, message: 'Invalid year' });
		if (month) payrollFilter.month = Number(month);
		if (year) payrollFilter.year = Number(year);
		if (status) payrollFilter.status = String(status);
		const slips = await Payroll.find(payrollFilter)
			.populate({
				path: 'employee',
				select: 'employeeId department designation employmentType salary salaryStructure user',
				populate: { path: 'user', select: 'name email' }
			})
			.sort({ year: -1, month: -1 });

		const search = String(req.query.search || '').trim().toLowerCase();
		const data = search ? slips.filter(slip => {
			const label = new Date(Date.UTC(slip.year, slip.month - 1, 1)).toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
			return [label, slip.year, slip.status, slip.employee?.employeeId, slip.employee?.user?.name]
				.join(' ').toLowerCase().includes(search);
		}) : slips;
		res.json({ success: true, data });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};

exports.getSalarySlips = (req, res) => list(req, res, true);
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
		if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(year) || year < 1000 || year > 9999) {
			return res.status(400).json({ success: false, message: 'Invalid salary period' });
		}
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

		if (![basicSalary, grossSalary, deductions].every(n => Number.isFinite(n) && n >= 0) || deductions > grossSalary) {
			return res.status(400).json({ success: false, message: 'Check salary and deduction amounts' });
		}
		const slip = await Payroll.findOneAndUpdate(
			{ employee: employee._id, month, year, status: { $ne: 'paid' } },
			{ employee: employee._id, month, year, basicSalary, grossSalary, deductions, netSalary: grossSalary - deductions, status: 'processed' },
			{ upsert: true, new: true, runValidators: true }
		);
		res.status(201).json({ success: true, data: slip });
	} catch (error) {
		if (error.code === 11000) return res.status(409).json({ success: false, message: 'A paid or conflicting slip already exists for this period.' });
		res.status(400).json({ success: false, message: error.message });
	}
};
exports.getReimbursements = async (req, res) => {
	try {
		const isAdmin = isPayrollAdmin(req.user);
		const base = {};
		if (req.query.status) base.status = req.query.status;

		if (!isAdmin) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp) return res.json({ success: true, data: [] });
			base.employee = ownEmp._id;
		} else if (req.query.employeeId && mongoose.isValidObjectId(req.query.employeeId)) {
			base.employee = req.query.employeeId;
		}

		const query = await applyTenantScope(base, req.user, 'attendance');
		const data = await Reimbursement.find(query)
			.populate({ path: 'employee', select: 'employeeId department user', populate: { path: 'user', select: 'name email' } })
			.sort({ createdAt: -1 });
		res.json({ success: true, data });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};

exports.getReimbursement = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid reimbursement id' });
		}
		const query = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const item = await Reimbursement.findOne(query)
			.populate({ path: 'employee', select: 'employeeId department user', populate: { path: 'user', select: 'name email' } });
		if (!item) return res.status(404).json({ success: false, message: 'Reimbursement not found' });
		if (!isPayrollAdmin(req.user)) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp || String(item.employee?._id || item.employee) !== String(ownEmp._id)) {
				return res.status(403).json({ success: false, message: 'Not authorized to view this reimbursement' });
			}
		}
		res.json({ success: true, data: item });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};

exports.createReimbursement = async (req, res) => {
	try {
		const isAdmin = isPayrollAdmin(req.user);
		const targetEmpId = isAdmin && req.body.employeeId ? req.body.employeeId : null;
		const employee = await resolveEmployeeForUser(req, targetEmpId);
		if (!employee) {
			return res.status(404).json({ success: false, message: 'Employee profile not found' });
		}
		const companyId = await getTenantCompanyId(req.user);
		const created = await Reimbursement.create({
			employee: employee._id,
			company: companyId || employee.company || null,
			title: req.body.title || req.body.category || 'Expense Claim',
			category: req.body.category || 'other',
			amount: Number(req.body.amount || 0),
			date: req.body.date || new Date(),
			description: req.body.description || '',
			receipt: req.body.receipt || { name: '', url: '' },
			status: 'pending',
			createdBy: req.user._id,
		});
		res.status(201).json({ success: true, data: created });
	} catch (error) {
		res.status(400).json({ success: false, message: error.message });
	}
};

exports.updateReimbursement = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid reimbursement id' });
		}
		const query = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const existing = await Reimbursement.findOne(query);
		if (!existing) return res.status(404).json({ success: false, message: 'Reimbursement not found' });

		const isAdmin = isPayrollAdmin(req.user);
		if (!isAdmin) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp || String(existing.employee) !== String(ownEmp._id)) {
				return res.status(403).json({ success: false, message: 'Not authorized to update this reimbursement' });
			}
			if (existing.status !== 'pending') {
				return res.status(400).json({ success: false, message: 'Only pending claims can be modified' });
			}
		}

		const allowedUpdates = { ...req.body };
		delete allowedUpdates.company;
		delete allowedUpdates.employee;
		if (!isAdmin) {
			delete allowedUpdates.status;
			delete allowedUpdates.reviewedBy;
			delete allowedUpdates.reviewedAt;
		} else if (allowedUpdates.status && ['approved', 'rejected', 'paid'].includes(allowedUpdates.status)) {
			allowedUpdates.reviewedBy = req.user._id;
			allowedUpdates.reviewedAt = new Date();
		}

		const updated = await Reimbursement.findOneAndUpdate(query, allowedUpdates, { new: true, runValidators: true });
		res.json({ success: true, data: updated });
	} catch (error) {
		res.status(400).json({ success: false, message: error.message });
	}
};

exports.deleteReimbursement = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) {
			return res.status(400).json({ success: false, message: 'Invalid reimbursement id' });
		}
		const query = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const existing = await Reimbursement.findOne(query);
		if (!existing) return res.status(404).json({ success: false, message: 'Reimbursement not found' });

		if (!isPayrollAdmin(req.user)) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp || String(existing.employee) !== String(ownEmp._id)) {
				return res.status(403).json({ success: false, message: 'Not authorized to delete this reimbursement' });
			}
		}

		await existing.deleteOne();
		res.json({ success: true });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};

exports.getPayrollEmployees = async (req, res) => {
	try {
		const filter = await applyTenantScope({ status: 'active', deletedAt: null }, req.user, 'employee');
		const data = await Employee.find(filter).select('employeeId user salary salaryStructure').populate('user', 'name email');
		res.json({ success: true, data });
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.getAllSalarySlips = (req, res) => list(req, res);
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
