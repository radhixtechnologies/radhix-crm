const mongoose = require('mongoose');
const Goal = require('../models/Goal');
const PerformanceReview = require('../models/PerformanceReview');
const Employee = require('../models/Employee');
const AppraisalCycle = require('../models/AppraisalCycle');
const { applyTenantScope, getTenantCompanyId, isTeamManagerOrAdmin } = require('../utils/tenantHelper');

const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const isAdminUser = (user) => isTeamManagerOrAdmin(user);
const result = (res, data) => res.json({ success: true, data });
const populateReview = (query) => query
	.populate({ path: 'employee', select: 'employeeId designation department user', populate: { path: 'user', select: 'name email' } })
	.populate('appraisalCycle', 'name type startDate endDate status');

const assignCycleReviews = async (cycle, user) => {
	const empFilter = await applyTenantScope({ status: 'active', deletedAt: null }, user, 'employee');
	const employees = await Employee.find(empFilter).select('_id');
	if (!employees.length) return;

	await PerformanceReview.bulkWrite(employees.map(({ _id }) => ({
		updateOne: {
			filter: { employee: _id, appraisalCycle: cycle._id },
			update: { $setOnInsert: { employee: _id, appraisalCycle: cycle._id, cycle: cycle.name, status: 'pending' } },
			upsert: true,
		},
	})));
};
exports.getGoals = async (req, res) => {
	try {
		const isAdmin = isAdminUser(req.user);
		const requestedEmpId = isAdmin ? req.params.employeeId : null;
		if (requestedEmpId && !mongoose.isValidObjectId(requestedEmpId)) {
			return res.status(400).json({ success: false, message: 'Invalid employee id' });
		}
		const employee = requestedEmpId || (await Employee.findOne({ user: req.user._id, deletedAt: null }))?._id;
		const filter = await applyTenantScope(employee ? { assignedTo: employee } : {}, req.user, 'goal');
		result(res, await Goal.find(filter).populate('assignedTo', 'employeeId designation').sort({ targetDate: 1 }));
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.getGoal = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid goal id' });
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'goal');
		const goal = await Goal.findOne(filter);
		if (!goal) return res.status(404).json({ success: false, message: 'Goal not found' });
		result(res, goal);
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.getAllGoals = async (req, res) => {
	try {
		const isAdmin = isAdminUser(req.user);
		let baseFilter = {};
		if (!isAdmin) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp) return result(res, []);
			baseFilter.assignedTo = ownEmp._id;
		}
		const filter = await applyTenantScope(baseFilter, req.user, 'goal');
		result(res, await Goal.find(filter).populate('assignedTo', 'employeeId designation').sort({ targetDate: 1 }));
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.createGoal = async (req, res) => {
	try {
		const companyId = await getTenantCompanyId(req.user);
		const payload = { ...(req.body || {}) };
		delete payload._id;
		delete payload.company;
		res.status(201).json({
			success: true,
			data: await Goal.create({
				...payload,
				employee: payload.employee || payload.assignedTo,
				company: companyId || null,
				assignedBy: req.user._id,
			}),
		});
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.updateGoal = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid goal id' });
		const updates = { ...(req.body || {}) };
		delete updates._id;
		delete updates.company;
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'goal');
		const goal = await Goal.findOneAndUpdate(filter, updates, { new: true, runValidators: true });
		if (!goal) return res.status(404).json({ success: false, message: 'Goal not found' });
		result(res, goal);
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.deleteGoal = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid goal id' });
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'goal');
		const goal = await Goal.findOneAndDelete(filter);
		if (!goal) return res.status(404).json({ success: false, message: 'Goal not found' });
		res.json({ success: true, message: 'Goal deleted', data: { _id: goal._id } });
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.createReview = async (req, res) => {
	try {
		const payload = { ...(req.body || {}) };
		delete payload._id;
		if (payload.employee) {
			if (!mongoose.isValidObjectId(payload.employee)) return res.status(400).json({ success: false, message: 'Invalid employee id' });
			const emp = await Employee.findOne(await applyTenantScope({ _id: payload.employee, deletedAt: null }, req.user, 'employee'));
			if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
		}
		res.status(201).json({ success: true, data: await PerformanceReview.create({ ...payload, reviewer: req.user._id }) });
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.updateReview = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid review id' });
		const updates = { ...(req.body || {}) };
		delete updates._id;
		const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
		const review = await PerformanceReview.findOneAndUpdate(filter, updates, { new: true, runValidators: true });
		if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
		result(res, review);
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.getReviews = async (req, res) => {
	try {
		const isAdmin = isAdminUser(req.user);
		const employee = isAdmin
			? (req.query.employeeId || req.params.employeeId)
			: (await Employee.findOne({ user: req.user._id, deletedAt: null }))?._id;
		if (!isAdmin && !employee) return result(res, []);
		const filter = await applyTenantScope(employee ? { employee } : {}, req.user, 'attendance');
		result(res, await populateReview(PerformanceReview.find(filter)).sort({ createdAt: -1 }));
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.getAllReviews = async (req, res) => {
	try {
		const isAdmin = isAdminUser(req.user);
		let baseFilter = {};
		if (!isAdmin) {
			const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id');
			if (!ownEmp) return result(res, []);
			baseFilter.employee = ownEmp._id;
		}
		const filter = await applyTenantScope(baseFilter, req.user, 'attendance');
		result(res, await populateReview(PerformanceReview.find(filter)).sort({ createdAt: -1 }));
	}
	catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.submitSelfReview = async (req, res) => {
	try {
		const employee = await Employee.findOne({ user: req.user._id, status: 'active', deletedAt: null });
		if (!employee) return res.status(404).json({ success: false, message: 'Active employee record not found' });

		const selfAssessment = req.body.selfReview || req.body || {};
		const rating = Number(selfAssessment.rating);
		if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
			return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
		}

		const targetReviewId = req.params.id || req.body.reviewId;
		let review;
		if (targetReviewId) {
			if (!mongoose.isValidObjectId(targetReviewId)) return res.status(400).json({ success: false, message: 'Invalid review id' });
			review = await PerformanceReview.findOne({ _id: targetReviewId, employee: employee._id });
			if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
		} else {
			const cycleFilter = await applyTenantScope({ _id: req.body.appraisalCycleId, status: 'active' }, req.user, 'default');
			const cycle = await AppraisalCycle.findOne(cycleFilter);
			if (!cycle) return res.status(404).json({ success: false, message: 'Active appraisal cycle not found' });
			review = await PerformanceReview.findOne({ employee: employee._id, appraisalCycle: cycle._id });
			if (!review) {
				review = new PerformanceReview({ employee: employee._id, appraisalCycle: cycle._id, cycle: cycle.name, status: 'pending' });
			}
		}

		if (review.selfAssessment?.submittedAt || review.status === 'completed') {
			return res.status(409).json({ success: false, message: 'Self-review has already been submitted' });
		}

		review.selfAssessment = { ...selfAssessment, rating, submittedAt: new Date() };
		review.status = 'self_submitted';
		await review.save();
		result(res, review);
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.submitManagerReview = async (req, res) => {
	try {
		const targetReviewId = req.params.id || req.body.reviewId || req.body._id;
		if (!targetReviewId || !mongoose.isValidObjectId(targetReviewId)) {
			return res.status(400).json({ success: false, message: 'Valid review id is required' });
		}
		const managerAssessment = req.body.managerReview || req.body || {};
		const reviewScope = await applyTenantScope({ _id: targetReviewId }, req.user, 'attendance');
		const existingReview = await PerformanceReview.findOne(reviewScope);
		if (!existingReview) return res.status(404).json({ success: false, message: 'Review not found' });
		if (!['self_submitted', 'completed'].includes(existingReview.status)) {
			return res.status(400).json({ success: false, message: 'Employee must submit a self-review before manager assessment' });
		}
		const review = await PerformanceReview.findOneAndUpdate(reviewScope, {
			managerAssessment: { ...managerAssessment, submittedAt: new Date() },
			finalRating: managerAssessment.overallRating ?? managerAssessment.rating,
			status: 'completed',
			reviewer: req.user._id,
		}, { new: true, runValidators: true });
		if (!review) return res.status(404).json({ success: false, message: 'Review not found' });
		result(res, review);
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.submitSelfAssessment = exports.submitSelfReview;
exports.submitManagerAssessment = exports.submitManagerReview;
exports.getEmployeeReviews = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.employeeId)) return res.status(400).json({ success: false, message: 'Invalid employee id' });
		const emp = await Employee.findOne(await applyTenantScope({ _id: req.params.employeeId, deletedAt: null }, req.user, 'employee')).select('_id user');
		if (!emp) return res.status(404).json({ success: false, message: 'Employee not found' });
		if (!isAdminUser(req.user) && String(emp.user) !== String(req.user._id)) {
			return res.status(403).json({ success: false, message: 'Not authorized' });
		}
		result(res, await PerformanceReview.find({ employee: emp._id }).sort({ createdAt: -1 }));
	} catch (e) { res.status(500).json({ success: false, message: e.message }); }
};
exports.createCycle = async (req, res) => {
	try {
		if (new Date(req.body.endDate) <= new Date(req.body.startDate)) {
			return res.status(400).json({ success: false, message: 'End date must be after start date' });
		}
		const companyId = await getTenantCompanyId(req.user);
		const payload = { ...(req.body || {}) };
		delete payload._id;
		delete payload.company;
		const cycle = await AppraisalCycle.create({ ...payload, company: companyId || null, createdBy: req.user._id });
		if (cycle.status === 'active') await assignCycleReviews(cycle, req.user);
		res.status(201).json({ success: true, data: cycle });
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.updateCycle = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid cycle id' });
		if (req.body.startDate && req.body.endDate && new Date(req.body.endDate) <= new Date(req.body.startDate)) {
			return res.status(400).json({ success: false, message: 'End date must be after start date' });
		}
		if (req.body.status === 'completed') {
			const pendingFilter = await applyTenantScope({ appraisalCycle: req.params.id, status: { $ne: 'completed' } }, req.user, 'attendance');
			const pendingReviews = await PerformanceReview.countDocuments(pendingFilter);
			if (pendingReviews > 0) {
				return res.status(400).json({ success: false, message: `${pendingReviews} reviews must be completed before closing this cycle` });
			}
		}
		const updates = { ...(req.body || {}) };
		delete updates._id;
		delete updates.company;
		const cycle = await AppraisalCycle.findOneAndUpdate(
			await applyTenantScope({ _id: req.params.id }, req.user, 'default'),
			updates,
			{ new: true, runValidators: true }
		);
		if (!cycle) return res.status(404).json({ success: false, message: 'Appraisal cycle not found' });
		if (cycle.status === 'active') await assignCycleReviews(cycle, req.user);
		result(res, cycle);
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};
exports.getCycles = async (req, res) => {
	try {
		const filter = await applyTenantScope({}, req.user, 'default');
		result(res, await AppraisalCycle.find(filter).populate('createdBy', 'name').sort({ startDate: -1 }));
	}
	catch (e) { res.status(500).json({ success: false, message: e.message }); }
};