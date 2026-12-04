const financeReports = require('../financeReportController');
const Invoice = require('../../models/Invoice');
const Expense = require('../../models/Expense');
const Payroll = require('../../models/Payroll');
const { applyTenantScope } = require('../../utils/tenantHelper');

const buildSafeExportQuery = (query = {}, allowedFields = []) => {
	const clean = {};
	allowedFields.forEach((field) => {
		const val = query[field];
		if (val !== undefined && val !== '' && typeof val !== 'object') {
			clean[field] = val;
		}
	});
	return clean;
};

exports.exportInvoices = async (req, res) => {
	try {
		const filter = await applyTenantScope(
			buildSafeExportQuery(req.query, ['status']),
			req.user,
			'default'
		);
		res.json(await Invoice.find(filter).sort({ createdAt: -1 }).lean());
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.exportExpenses = async (req, res) => {
	try {
		const base = buildSafeExportQuery(req.query, ['status', 'category', 'expenseType']);
		if (req.query.isRecurring === 'true' || req.query.isRecurring === 'false') {
			base.isRecurring = req.query.isRecurring === 'true';
		}
		const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
		if (search) {
			const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			base.$or = ['title', 'vendor', 'reference', 'description'].map((field) => ({
				[field]: { $regex: safeSearch, $options: 'i' },
			}));
		}
		if (req.query.vendor) {
			const safeVendor = String(req.query.vendor).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			base.vendor = { $regex: safeVendor, $options: 'i' };
		}
		const startDate = req.query.dateFrom || req.query.startDate;
		const endDate = req.query.dateTo || req.query.endDate;
		if (startDate || endDate) {
			base.date = {};
			if (startDate) {
				const start = new Date(startDate);
				if (Number.isNaN(start.getTime())) {
					return res.status(400).json({ success: false, message: 'Invalid start date' });
				}
				start.setUTCHours(0, 0, 0, 0);
				base.date.$gte = start;
			}
			if (endDate) {
				const end = new Date(endDate);
				if (Number.isNaN(end.getTime())) {
					return res.status(400).json({ success: false, message: 'Invalid end date' });
				}
				end.setUTCHours(23, 59, 59, 999);
				base.date.$lte = end;
			}
		}
		const filter = await applyTenantScope(base, req.user, 'default');
		res.json(await Expense.find(filter).sort({ date: -1 }).lean());
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.exportPayroll = async (req, res) => {
	try {
		const base = buildSafeExportQuery(req.query, ['status']);
		if (req.query.month) base.month = Number(req.query.month);
		if (req.query.year) base.year = Number(req.query.year);
		const filter = await applyTenantScope(base, req.user, 'attendance');
		res.json(await Payroll.find(filter).populate('employee').sort({ year: -1, month: -1 }).lean());
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};
exports.getFinancialSummary = financeReports.getRevenueDashboard;
exports.getExpenseStats = async (req, res) => {
	try {
		const baseMatch = {};
		if (req.query.category) baseMatch.category = String(req.query.category);
		if (req.query.status) baseMatch.status = String(req.query.status);
		if (req.query.expenseType) baseMatch.expenseType = String(req.query.expenseType);
		if (req.query.isRecurring === 'true' || req.query.isRecurring === 'false') {
			baseMatch.isRecurring = req.query.isRecurring === 'true';
		}
		const startDate = req.query.dateFrom || req.query.startDate;
		const endDate = req.query.dateTo || req.query.endDate;
		if (startDate || endDate) {
			baseMatch.date = {};
			if (startDate) {
				const start = new Date(startDate);
				if (Number.isNaN(start.getTime())) {
					return res.status(400).json({ success: false, message: 'Invalid start date' });
				}
				start.setUTCHours(0, 0, 0, 0);
				baseMatch.date.$gte = start;
			}
			if (endDate) {
				const end = new Date(endDate);
				if (Number.isNaN(end.getTime())) {
					return res.status(400).json({ success: false, message: 'Invalid end date' });
				}
				end.setUTCHours(23, 59, 59, 999);
				baseMatch.date.$lte = end;
			}
		}

		const match = await applyTenantScope(baseMatch, req.user, 'default');

		const [categoryWise, scopeWise, totals] = await Promise.all([
			Expense.aggregate([
			{ $match: match },
			{
				$group: {
					_id: '$category',
					total: {
						$sum: {
							$cond: [
								{ $gt: ['$total', 0] },
								'$total',
								{ $add: [{ $ifNull: ['$amount', 0] }, { $ifNull: ['$tax', 0] }] },
							],
						},
					},
					count: { $sum: 1 },
				},
			},
			{ $sort: { total: -1 } },
			]),
			Expense.aggregate([
				{ $match: match },
				{
					$addFields: {
						resolvedExpenseType: {
							$switch: {
								branches: [
									{ case: { $ne: [{ $ifNull: ['$relatedDeal', null] }, null] }, then: 'deal' },
									{ case: { $in: ['$expenseType', ['office', 'deal', 'operational']] }, then: '$expenseType' },
									{
										case: {
											$in: ['$category', [
												'office-rent',
												'electricity-utilities',
												'salary-wages',
												'pantry-tea',
												'stationery-supplies',
												'maintenance-repairs',
												'internet',
												'hardware',
												'office',
											]],
										},
										then: 'office',
									},
								],
								default: 'operational',
							},
						},
					},
				},
				{
					$group: {
						_id: '$resolvedExpenseType',
						total: {
							$sum: {
								$cond: [
									{ $gt: ['$total', 0] },
									'$total',
									{ $add: [{ $ifNull: ['$amount', 0] }, { $ifNull: ['$tax', 0] }] },
								],
							},
						},
						count: { $sum: 1 },
					},
				},
				{ $sort: { total: -1 } },
			]),
			Expense.aggregate([
				{ $match: match },
				{
					$group: {
						_id: null,
						totalAmount: {
							$sum: {
								$cond: [
									{ $gt: ['$total', 0] },
									'$total',
									{ $add: [{ $ifNull: ['$amount', 0] }, { $ifNull: ['$tax', 0] }] },
								],
							},
						},
						count: { $sum: 1 },
						recurringCount: { $sum: { $cond: ['$isRecurring', 1, 0] } },
					},
				},
			]),
		]);

		res.json({
			success: true,
			data: {
				categoryWise: categoryWise.map(({ _id, ...category }) => ({ category: _id, ...category })),
				scopeWise: scopeWise.map(({ _id, ...scope }) => ({ expenseType: _id, ...scope })),
				summary: totals[0] || { totalAmount: 0, count: 0, recurringCount: 0 },
			},
		});
	} catch (error) {
		res.status(500).json({ success: false, message: error.message });
	}
};