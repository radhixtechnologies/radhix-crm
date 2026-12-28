const mongoose = require('mongoose');
const Payment = require('../models/Payment');
const Invoice = require('../models/Invoice');
const Deal = require('../models/Deal');
const Client = require('../models/Client');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const { syncClientRevenue } = require('../utils/clientFinancials');

const escapeRegex = (v) => String(v || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail = (res, error) => res.status(500).json({ success: false, message: error.message });

exports.getAllPayments = async (req, res) => {
	try {
		const { status, search, startDate, endDate, dealId } = req.query;
		const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
		const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
		let query = {};

		if (status && typeof status === 'string') query.status = status.toLowerCase();
		if (dealId) {
			if (!mongoose.isValidObjectId(dealId)) return res.status(400).json({ success: false, message: 'Invalid deal id' });
			query.relatedDeal = dealId;
		}
		if (startDate || endDate) {
			query.paidAt = {};
			if (startDate) query.paidAt.$gte = new Date(startDate);
			if (endDate) {
				const end = new Date(endDate);
				end.setHours(23, 59, 59, 999);
				query.paidAt.$lte = end;
			}
		}
		if (search && typeof search === 'string' && search.trim()) {
			const rx = escapeRegex(search.trim());
			const [invoiceIds, dealIds] = await Promise.all([
				Invoice.find(await applyTenantScope({ invoiceNumber: { $regex: rx, $options: 'i' } }, req.user, 'default')).distinct('_id'),
				Deal.find(await applyTenantScope({ title: { $regex: rx, $options: 'i' }, isDeleted: { $ne: true } }, req.user, 'deal')).distinct('_id'),
			]);
			query.$or = [
				{ invoice: { $in: invoiceIds } },
				{ relatedDeal: { $in: dealIds } },
				{ reference: { $regex: rx, $options: 'i' } },
			];
		}

		query = await applyTenantScope(query, req.user, 'default');

		const [payments, total, aggregate] = await Promise.all([
			Payment.find(query)
				.populate({ path: 'invoice', populate: { path: 'client', select: 'company name' } })
				.populate('relatedDeal', 'title contactName company value status stage')
				.populate('client', 'name company')
				.sort({ paidAt: -1 })
				.skip((page - 1) * limit)
				.limit(limit),
			Payment.countDocuments(query),
			Payment.aggregate([
				{ $match: query },
				{
					$group: {
						_id: null,
						totalAmount: { $sum: '$amount' },
						completedAmount: {
							$sum: { $cond: [{ $eq: ['$status', 'completed'] }, '$amount', 0] },
						},
						completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } },
						refunded: { $sum: { $cond: [{ $eq: ['$status', 'refunded'] }, 1, 0] } },
						refundedAmount: { $sum: { $ifNull: ['$refundedAmount', 0] } },
					},
				},
			]),
		]);

		res.json({
			success: true,
			data: payments,
			total,
			pages: Math.ceil(total / limit),
			page,
			summary: { total, totalAmount: 0, completedAmount: 0, completed: 0, pending: 0, refundedAmount: 0, ...aggregate[0] },
		});
	} catch (error) {
		fail(res, error);
	}
};

exports.getPaymentById = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid payment id' });
		const payment = await Payment.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'))
			.populate({ path: 'invoice', populate: { path: 'client', select: 'company name' } })
			.populate('relatedDeal', 'title contactName company value status stage')
			.populate('client', 'name company')
			.populate('createdBy', 'name email');
		if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });
		res.json({ success: true, data: payment });
	} catch (error) {
		fail(res, error);
	}
};

exports.getPaymentsByInvoice = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.invoiceId)) return res.status(400).json({ success: false, message: 'Invalid invoice id' });
		const filter = await applyTenantScope({ invoice: req.params.invoiceId }, req.user, 'default');
		res.json({ success: true, data: await Payment.find(filter).sort({ paidAt: -1 }) });
	} catch (e) { fail(res, e); }
};

exports.createPayment = async (req, res) => {
	try {
		const { invoice: invoiceId, relatedDeal: dealId, amount, paymentDate, paymentMethod, referenceNumber, transactionId, notes } = req.body || {};
		const paymentAmount = Number(amount);
		if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
			return res.status(400).json({ success: false, message: 'Invalid payment amount' });
		}

		const companyId = await getTenantCompanyId(req.user);

		if (invoiceId) {
			if (!mongoose.isValidObjectId(invoiceId)) return res.status(400).json({ success: false, message: 'Invalid invoice id' });
			const invoice = await Invoice.findOne(await applyTenantScope({ _id: invoiceId }, req.user, 'default'));
			if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
			const balance = invoice.total - (invoice.amountPaid || 0);
			if (paymentAmount > balance) return res.status(400).json({ success: false, message: 'Payment exceeds invoice balance due' });

			const payment = await Payment.create({
				company: invoice.company || companyId || null,
				invoice: invoiceId,
				relatedDeal: invoice.relatedDeal || (mongoose.isValidObjectId(dealId) ? dealId : null),
				client: invoice.client || null,
				amount: paymentAmount,
				paidAt: paymentDate || new Date(),
				method: paymentMethod || 'bank_transfer',
				reference: referenceNumber || transactionId || '',
				notes: notes || '',
				createdBy: req.user._id,
			});
			invoice.amountPaid = (invoice.amountPaid || 0) + paymentAmount;
			invoice.balanceDue = Math.max(0, invoice.total - invoice.amountPaid);
			invoice.status = invoice.balanceDue === 0 ? 'paid' : 'partially-paid';
			invoice.paymentDate = payment.paidAt;
			await invoice.save();
			if (payment.client) await syncClientRevenue(payment.client);
			const { dispatchOutboundEvent } = require('../utils/outboundDispatcher');
			const { awardLoyaltyPoints } = require('../utils/ecosystemHooks');
			if (payment.company) {
				dispatchOutboundEvent(payment.company, 'invoice.paid', {
					paymentId: payment._id,
					invoiceNumber: invoice.invoiceNumber,
					amount: paymentAmount,
					status: invoice.status,
				}).catch(() => {});
				if (payment.client) {
					Client.findById(payment.client).select('name phone').lean().then((cli) => {
						if (cli) {
							return awardLoyaltyPoints({
								companyId: payment.company,
								customerName: cli.name,
								phone: cli.phone,
								amount: paymentAmount,
								note: `Payment for ${invoice.invoiceNumber}`,
							});
						}
						return null;
					}).catch(() => {});
				}
			}
			return res.status(201).json({ success: true, payment, data: payment });
		}

		if (dealId) {
			if (!mongoose.isValidObjectId(dealId)) return res.status(400).json({ success: false, message: 'Invalid deal id' });
			const deal = await Deal.findOne(await applyTenantScope({ _id: dealId, isDeleted: { $ne: true } }, req.user, 'deal'));
			if (!deal) return res.status(404).json({ success: false, message: 'Deal not found' });

			const payment = await Payment.create({
				company: deal.tenantCompany || companyId || null,
				invoice: null,
				relatedDeal: deal._id,
				client: deal.client || null,
				amount: paymentAmount,
				paidAt: paymentDate || new Date(),
				method: paymentMethod || 'bank_transfer',
				reference: referenceNumber || transactionId || '',
				notes: notes || '',
				createdBy: req.user._id,
			});
			if (payment.client) await syncClientRevenue(payment.client);
			const { dispatchOutboundEvent } = require('../utils/outboundDispatcher');
			const { awardLoyaltyPoints } = require('../utils/ecosystemHooks');
			if (payment.company) {
				dispatchOutboundEvent(payment.company, 'invoice.paid', {
					paymentId: payment._id,
					title: deal.title,
					amount: paymentAmount,
					status: 'completed',
				}).catch(() => {});
				if (payment.client) {
					Client.findById(payment.client).select('name phone').lean().then((cli) => {
						if (cli) {
							return awardLoyaltyPoints({
								companyId: payment.company,
								customerName: cli.name,
								phone: cli.phone,
								amount: paymentAmount,
								note: `Payment for deal ${deal.title}`,
							});
						}
						return null;
					}).catch(() => {});
				}
			}
			return res.status(201).json({ success: true, payment, data: payment });
		}

		return res.status(400).json({ success: false, message: 'Either invoice or relatedDeal is required' });
	} catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updatePayment = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid payment id' });
		const { method, reference, notes, paidAt } = req.body || {};
		const updates = {};
		if (method !== undefined) updates.method = method;
		if (reference !== undefined) updates.reference = reference;
		if (notes !== undefined) updates.notes = notes;
		if (paidAt !== undefined) updates.paidAt = paidAt;

		const updated = await Payment.findOneAndUpdate(
			await applyTenantScope({ _id: req.params.id }, req.user, 'default'),
			updates,
			{ new: true, runValidators: true }
		);
		if (!updated) return res.status(404).json({ success: false, message: 'Payment not found' });
		res.json({ success: true, data: updated });
	} catch (e) { fail(res, e); }
};

exports.deletePayment = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid payment id' });
		const payment = await Payment.findOneAndDelete(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
		if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });

		const netAmount = Math.max(0, payment.amount - (payment.refundedAmount || 0));
		if (payment.invoice) {
			const invoice = await Invoice.findById(payment.invoice);
			if (invoice && netAmount > 0) {
				invoice.amountPaid = Math.max(0, (invoice.amountPaid || 0) - netAmount);
				invoice.balanceDue = Math.max(0, invoice.total - invoice.amountPaid);
				invoice.status = invoice.balanceDue === 0 ? 'paid' : invoice.amountPaid > 0 ? 'partially-paid' : 'pending';
				await invoice.save();
			}
		}
		if (payment.client) await syncClientRevenue(payment.client);
		res.json({ success: true });
	} catch (error) {
		fail(res, error);
	}
};

exports.refundPayment = async (req, res) => {
	try {
		if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid payment id' });
		const payment = await Payment.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
		if (!payment) return res.status(404).json({ success: false, message: 'Payment not found' });

		const remainingAmount = payment.amount - (payment.refundedAmount || 0);
		const refundAmount = Number(req.body.refundAmount || remainingAmount);
		if (payment.status === 'refunded' || refundAmount <= 0 || refundAmount > remainingAmount) {
			return res.status(400).json({ success: false, message: 'Refund amount must be greater than zero and no more than the remaining payment amount.' });
		}
		if (!req.body.refundReason?.trim()) {
			return res.status(400).json({ success: false, message: 'Refund reason is required.' });
		}

		payment.refundedAmount = (payment.refundedAmount || 0) + refundAmount;
		payment.refundedAt = new Date();
		payment.refundReason = req.body.refundReason.trim();
		if (payment.refundedAmount >= payment.amount) payment.status = 'refunded';
		await payment.save();

		if (payment.invoice) {
			const invoice = await Invoice.findById(payment.invoice);
			if (invoice) {
				invoice.amountPaid = Math.max(0, (invoice.amountPaid || 0) - refundAmount);
				invoice.balanceDue = Math.max(0, invoice.total - invoice.amountPaid);
				invoice.status = invoice.balanceDue === 0 ? 'paid' : invoice.amountPaid > 0 ? 'partially-paid' : 'pending';
				await invoice.save();
			}
		}
		if (payment.client) await syncClientRevenue(payment.client);

		res.json({ success: true, data: payment });
	} catch (error) {
		fail(res, error);
	}
};