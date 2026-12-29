const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Expense = require('../models/Expense');
const Client = require('../models/Client');
const Deal = require('../models/Deal');
const Company = require('../models/Company');
const logActivity = require('../utils/activityLogger');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const { parseInvoicePdfBuffer } = require('../utils/invoicePdfParser');
const { generateGstTaxInvoicePDF, generateInvoiceQrDataUrl, resolveSellerDetails } = require('../utils/gstTaxInvoicePdf');
const {
  getRecurringScheduleFields,
  hasRecurringScheduleChanged,
  normalizeRecurringFlag,
} = require('../utils/expenseRecurrence');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const OFFICE_EXPENSE_CATEGORIES = new Set([
  'office-rent',
  'electricity-utilities',
  'salary-wages',
  'pantry-tea',
  'stationery-supplies',
  'maintenance-repairs',
  'internet',
  'hardware',
  'office',
]);
const EXPENSE_TYPES = new Set(['office', 'deal', 'operational']);

const inferExpenseType = (category, relatedDeal, explicitType) => {
  if (relatedDeal) return 'deal';
  if (EXPENSE_TYPES.has(explicitType)) return explicitType;
  return OFFICE_EXPENSE_CATEGORIES.has(category) ? 'office' : 'operational';
};

const nextInvoiceNumber = async (companyId) => {
  const scopeFilter = companyId ? { company: companyId } : { company: null };
  const count = await Invoice.countDocuments(scopeFilter);
  const latest = await Invoice.findOne(scopeFilter).sort({ createdAt: -1 }).select('invoiceNumber').lean();
  const match = String(latest?.invoiceNumber || '').match(/(\d+)$/);
  const nextSeq = Math.max(count + 1, match ? parseInt(match[1], 10) + 1 : 1);
  return `INV-${String(nextSeq).padStart(6, '0')}`;
};

const resolveSellerCompany = async (user) => {
  if (user?.company) {
    const byUserCompany = await Company.findById(user.company).lean();
    if (byUserCompany) return byUserCompany;
  }
  if (user?._id) {
    const owned = await Company.findOne({ owner: user._id }).lean();
    if (owned) return owned;
  }
  return {};
};

const computeInvoiceFinancials = (body = {}) => {
  const items = Array.isArray(body.items) ? body.items : [];
  const subtotal = items.reduce((sum, item) => sum + (Number(item.amount) || (Number(item.quantity) || 0) * (Number(item.rate) || 0)), 0)
    || Number(body.subtotal) || 0;
  const discount = Number(body.discount) || 0;
  const shipping = Number(body.shipping) || 0;
  const additionalCharges = Number(body.additionalCharges) || 0;

  const gd = body.gstDetails || {};
  const splitTax = (Number(gd.cgstAmount) || 0) + (Number(gd.sgstAmount) || 0) + (Number(gd.igstAmount) || 0);
  const tax = splitTax > 0 ? Number(splitTax.toFixed(2)) : (Number(body.tax) || 0);
  const splitTaxRate = (Number(gd.cgstRate) || 0) + (Number(gd.sgstRate) || 0) + (Number(gd.igstRate) || 0);
  const taxRate = splitTaxRate > 0 ? splitTaxRate : (Number(body.taxRate) || 0);
  const roundOff = Number(gd.roundOff) || 0;

  const computedTotal = Number((subtotal - discount + shipping + additionalCharges + tax + roundOff).toFixed(2));
  const total = body.total !== undefined && Number(body.total) > 0 && splitTax === 0 && !body.tax ? Number(body.total) : computedTotal;
  const amountPaid = Number(body.amountPaid) || 0;
  const balanceDue = Math.max(0, Number((total - amountPaid).toFixed(2)));

  return { subtotal, discount, shipping, additionalCharges, tax, taxRate, total, amountPaid, balanceDue };
};

// @desc    Get all invoices
// @route   GET /api/finance/invoices
// @access  Private
exports.getInvoices = async (req, res) => {
  try {
    const { status, search, startDate, endDate } = req.query;
    let query = {};

    if (status) query.status = status;
    if (startDate || endDate) {
      const from = startDate && new Date(startDate);
      const to = endDate && new Date(endDate);
      if (to && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) to.setUTCHours(23, 59, 59, 999);
      if ((from && !Number.isFinite(+from)) || (to && !Number.isFinite(+to)) || (from && to && from > to)) {
        return res.status(400).json({ success: false, message: 'Invalid invoice date range' });
      }
      query.issueDate = {};
      if (from) query.issueDate.$gte = from;
      if (to) query.issueDate.$lte = to;
    }
    if (String(search || '').trim()) {
      const pattern = new RegExp(escapeRegex(String(search).trim()), 'i');
      const clients = await Client.distinct('_id', { $or: [{ name: pattern }, { company: pattern }, { email: pattern }] });
      query.$or = [{ invoiceNumber: pattern }, { client: { $in: clients } }];
    }
    query = await applyTenantScope(query, req.user, 'default');
    const list = Invoice.find(query).populate('client', 'name company email')
      .populate('createdBy', 'name email').sort({ createdAt: -1, _id: -1 });
    // Existing reports request the full result without a page number.
    if (req.query.page === undefined) {
      const data = await list;
      return res.json({ success: true, count: data.length, data });
    }
    const page = Number(req.query.page);
    const limit = Number(req.query.limit || 10);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 500) {
      return res.status(400).json({ success: false, message: 'Invalid invoice page or limit' });
    }
    const [data, totals] = await Promise.all([
      list.skip((page - 1) * limit).limit(limit),
      Invoice.aggregate([
        { $match: Invoice.find(query).cast(Invoice) },
        { $group: { _id: null, total: { $sum: 1 }, totalAmount: { $sum: '$total' },
          paidAmount: { $sum: '$amountPaid' }, pendingAmount: { $sum: '$balanceDue' } } },
      ]),
    ]);
    const summary = totals[0] || { total: 0, totalAmount: 0, paidAmount: 0, pendingAmount: 0 };
    res.json({ success: true, data, count: data.length, total: summary.total, summary,
      pages: Math.ceil(summary.total / limit), page, limit });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single invoice
// @route   GET /api/finance/invoices/:id
// @access  Private
exports.getInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const invoice = await Invoice.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'))
      .populate('client')
      .populate('createdBy', 'name email company');

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    const company = await resolveSellerCompany(invoice.createdBy || req.user);
    const sellerDetails = resolveSellerDetails(company);
    const qrDataUrl = await generateInvoiceQrDataUrl(invoice, company);

    res.status(200).json({
      success: true,
      data: invoice,
      sellerDetails,
      qrDataUrl,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

const validateInvoiceAmounts = (body = {}) => {
  const { validateNonNegativeNumber } = require('../utils/validators');
  const items = Array.isArray(body.items) ? body.items : [];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i] || {};
    const qErr = validateNonNegativeNumber(it.quantity, `Item ${i + 1} quantity`, { allowZero: false });
    if (qErr && it.quantity !== undefined && it.quantity !== '') return qErr;
    const rErr = validateNonNegativeNumber(it.rate ?? it.unitPrice, `Item ${i + 1} rate`, { allowZero: true });
    if (rErr) return rErr;
  }
  for (const [field, label, max] of [
    ['discount', 'Discount', null],
    ['taxRate', 'Tax rate (%)', 100],
    ['shipping', 'Shipping', null],
    ['additionalCharges', 'Additional charges', null],
    ['amountPaid', 'Amount paid', null],
  ]) {
    if (body[field] !== undefined && body[field] !== '') {
      const err = validateNonNegativeNumber(body[field], label, { allowZero: true, max });
      if (err) return err;
    }
  }
  return null;
};

// @desc    Create invoice
// @route   POST /api/finance/invoices
// @access  Private
exports.createInvoice = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const safeBody = { ...(req.body || {}) };
    delete safeBody._id;
    delete safeBody.company;
    delete safeBody.createdBy;

    const invErr = validateInvoiceAmounts(safeBody);
    if (invErr) return res.status(400).json({ success: false, message: invErr });

    const financials = computeInvoiceFinancials(safeBody);

    let invoiceNumber = String(safeBody.invoiceNumber || '').trim();
    const numScope = companyId ? { company: companyId, invoiceNumber } : { company: null, invoiceNumber };
    if (!invoiceNumber || await Invoice.exists(numScope)) {
      invoiceNumber = invoiceNumber
        ? `${invoiceNumber}-${Date.now().toString().slice(-4)}`
        : await nextInvoiceNumber(companyId);
    }

    const invoice = await Invoice.create({
      ...safeBody,
      company: companyId || null,
      invoiceNumber,
      ...financials,
      createdBy: req.user._id,
    });

    // Log activity
    await logActivity(req.user._id, 'create', 'finance', 'Invoice', invoice._id, safeBody, req.ip);

    res.status(201).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Create invoice from deal
// @route   POST /api/finance/invoices/from-deal/:dealId
// @access  Private
exports.createInvoiceFromDeal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.dealId)) {
      return res.status(400).json({ success: false, message: 'Invalid deal id' });
    }
    const deal = await Deal.findOne(
      await applyTenantScope({ _id: req.params.dealId, isDeleted: { $ne: true } }, req.user, 'deal')
    ).populate('client');

    if (!deal) {
      return res.status(404).json({ success: false, message: 'Deal not found' });
    }

    // STRICT BUSINESS RULE: Invoice can only be generated from WON deals
    if (!['won', 'closed-won'].includes(deal.stage)) {
      return res.status(403).json({
        success: false,
        message: 'Invoice can only be generated after the deal is marked as WON.',
        currentStage: deal.stage,
        requiredStage: 'closed-won'
      });
    }

    if (!deal.client?._id) {
      return res.status(400).json({ success: false, message: 'Deal must have a linked client before generating an invoice.' });
    }

    const companyId = deal.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    const invoiceNumber = await nextInvoiceNumber(companyId);

    const items = [{
      name: deal.title,
      description: deal.description || `Services for ${deal.title}`,
      quantity: 1,
      rate: deal.value || 0,
      amount: deal.value || 0
    }];

    const invoiceData = {
      company: companyId,
      invoiceNumber,
      client: deal.client._id,
      relatedDeal: deal._id,
      issueDate: new Date(),
      dueDate: new Date(new Date().setDate(new Date().getDate() + 30)),
      items,
      subtotal: deal.value || 0,
      total: deal.value || 0,
      balanceDue: deal.value || 0,
      status: 'draft',
      notes: `Generated automatically from Deal: ${deal.title}`,
      createdBy: req.user._id
    };

    const invoice = await Invoice.create(invoiceData);

    await logActivity(req.user._id, 'create', 'finance', 'Invoice', invoice._id, { source: 'deal', dealId: deal._id }, req.ip);

    res.status(201).json({
      success: true,
      message: 'Invoice generated successfully',
      data: invoice
    });

  } catch (error) {
    console.error('Error generating invoice from deal:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update invoice
// @route   PUT /api/finance/invoices/:id
// @access  Private
exports.updateInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const invoice = await Invoice.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.company;
    delete updates.createdBy;

    const invErr = validateInvoiceAmounts(updates);
    if (invErr) return res.status(400).json({ success: false, message: invErr });

    if (updates.items || updates.gstDetails) {
      const financials = computeInvoiceFinancials({
        items: updates.items || invoice.items,
        subtotal: updates.subtotal ?? invoice.subtotal,
        discount: updates.discount ?? invoice.discount,
        shipping: updates.shipping ?? invoice.shipping,
        additionalCharges: updates.additionalCharges ?? invoice.additionalCharges,
        tax: updates.tax ?? invoice.tax,
        taxRate: updates.taxRate ?? invoice.taxRate,
        amountPaid: updates.amountPaid ?? invoice.amountPaid,
        gstDetails: updates.gstDetails || invoice.gstDetails,
      });
      Object.assign(updates, financials);
    }

    if (updates.status === 'paid') {
      updates.paymentDate = new Date();
    }

    Object.assign(invoice, updates);
    await invoice.save();

    await logActivity(req.user._id, 'update', 'finance', 'Invoice', invoice._id, updates, req.ip);

    res.status(200).json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete invoice
// @route   DELETE /api/finance/invoices/:id
// @access  Private
exports.deleteInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const invoice = await Invoice.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: 'Invoice not found',
      });
    }

    await invoice.deleteOne();

    await logActivity(req.user._id, 'delete', 'finance', 'Invoice', invoice._id, null, req.ip);

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all expenses
// @route   GET /api/finance/expenses
// @access  Private
exports.getExpenses = async (req, res) => {
  try {
    const {
      category,
      status,
      startDate,
      endDate,
      dateFrom,
      dateTo,
      relatedDeal,
      expenseType,
      isRecurring,
      vendor,
      search,
    } = req.query;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 10));
    let query = {};

    if (category) query.category = category;
    if (status) query.status = status;
    if (expenseType) {
      if (!EXPENSE_TYPES.has(expenseType)) {
        return res.status(400).json({ success: false, message: 'Invalid expense type' });
      }
      query.expenseType = expenseType;
    }
    if (isRecurring === 'true' || isRecurring === 'false') {
      query.isRecurring = isRecurring === 'true';
    }
    if (vendor) query.vendor = { $regex: escapeRegex(String(vendor).trim()), $options: 'i' };
    if (search) {
      const searchRegex = { $regex: escapeRegex(String(search).trim()), $options: 'i' };
      query.$or = [
        { title: searchRegex },
        { category: searchRegex },
        { vendor: searchRegex },
        { reference: searchRegex },
        { description: searchRegex },
      ];
    }
    if (relatedDeal) {
      if (!mongoose.isValidObjectId(relatedDeal)) {
        return res.status(400).json({ success: false, message: 'Invalid deal id' });
      }
      query.relatedDeal = relatedDeal;
    }
    const from = dateFrom || startDate;
    const to = dateTo || endDate;
    if (from || to) {
      const dateBounds = {};
      if (from) {
        const fromDate = new Date(from);
        if (Number.isNaN(fromDate.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid start date' });
        }
        fromDate.setUTCHours(0, 0, 0, 0);
        dateBounds.$gte = fromDate;
      }
      if (to) {
        const toDate = new Date(to);
        if (Number.isNaN(toDate.getTime())) {
          return res.status(400).json({ success: false, message: 'Invalid end date' });
        }
        toDate.setUTCHours(23, 59, 59, 999);
        dateBounds.$lte = toDate;
      }
      query.date = dateBounds;
    }

    query = await applyTenantScope(query, req.user, 'default');

    const total = await Expense.countDocuments(query);
    const pages = Math.ceil(total / limit);
    const currentPage = pages ? Math.min(page, pages) : 1;
    const [expenses, aggregate] = await Promise.all([
      Expense.find(query)
        .populate('paidBy', 'employeeId')
        .populate('approvedBy', 'name email')
        .populate('relatedDeal', 'title contactName company value status stage')
        .sort({ date: -1, createdAt: -1 })
        .skip((currentPage - 1) * limit)
        .limit(limit),
      Expense.aggregate([
        { $match: query },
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
            paidCount: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, 1, 0] } },
            approvedCount: { $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] } },
            pendingCount: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
          },
        },
      ]),
    ]);

    res.status(200).json({
      success: true,
      count: total,
      total,
      page: currentPage,
      limit,
      pages,
      summary: aggregate[0] || { totalAmount: 0, paidCount: 0, approvedCount: 0, pendingCount: 0 },
      data: expenses,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single expense
// @route   GET /api/finance/expenses/:id
// @access  Private
exports.getExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const expense = await Expense.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'))
      .populate('paidBy', 'employeeId')
      .populate('approvedBy', 'name email')
      .populate('relatedDeal', 'title contactName company value status stage');

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found',
      });
    }

    res.status(200).json({
      success: true,
      data: expense,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Create expense
// @route   POST /api/finance/expenses
// @access  Private
exports.createExpense = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const payload = { ...(req.body || {}) };
    delete payload._id;
    delete payload.company;
    delete payload.createdBy;
    delete payload.approvedBy;
    delete payload.tax;
    delete payload.total;
    delete payload.recurringAnchorDate;
    delete payload.recurringSequence;
    delete payload.nextRecurringDate;
    delete payload.recurringSource;
    delete payload.recurringPeriod;
    const amount = Number(payload.amount);
    const taxRate = payload.taxRate === undefined || payload.taxRate === '' ? 0 : Number(payload.taxRate);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Expense amount must be greater than zero' });
    }
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      return res.status(400).json({ success: false, message: 'Tax rate must be between 0 and 100' });
    }
    if (payload.relatedDeal && !mongoose.isValidObjectId(payload.relatedDeal)) {
      return res.status(400).json({ success: false, message: 'Invalid deal id' });
    }
    if (payload.expenseType && !EXPENSE_TYPES.has(payload.expenseType)) {
      return res.status(400).json({ success: false, message: 'Invalid expense type' });
    }
    if (payload.isRecurring !== undefined && ![true, false, 'true', 'false'].includes(payload.isRecurring)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring setting' });
    }
    const isRecurring = normalizeRecurringFlag(payload.isRecurring);
    const recurringFields = getRecurringScheduleFields({
      isRecurring,
      recurringFrequency: payload.recurringFrequency || 'monthly',
      date: payload.date ? new Date(payload.date) : new Date(),
    });
    const expense = await Expense.create({
      ...payload,
      amount,
      taxRate,
      isRecurring,
      relatedDeal: payload.relatedDeal || null,
      expenseType: inferExpenseType(payload.category, payload.relatedDeal, payload.expenseType),
      company: companyId || null,
      createdBy: req.user._id,
      paidBy: payload.paidBy || null,
      ...recurringFields,
    });

    await logActivity(req.user._id, 'create', 'finance', 'Expense', expense._id, payload, req.ip);

    res.status(201).json({
      success: true,
      data: expense,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update expense
// @route   PUT /api/finance/expenses/:id
// @access  Private
exports.updateExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const expense = await Expense.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found',
      });
    }

    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.company;
    delete updates.createdBy;
    delete updates.approvedBy;
    delete updates.tax;
    delete updates.total;
    delete updates.recurringAnchorDate;
    delete updates.recurringSequence;
    delete updates.nextRecurringDate;
    delete updates.recurringSource;
    delete updates.recurringPeriod;
    if (updates.relatedDeal !== undefined) {
      if (updates.relatedDeal && !mongoose.isValidObjectId(updates.relatedDeal)) {
        return res.status(400).json({ success: false, message: 'Invalid deal id' });
      }
      updates.relatedDeal = updates.relatedDeal || null;
    }

    if (updates.expenseType && !EXPENSE_TYPES.has(updates.expenseType)) {
      return res.status(400).json({ success: false, message: 'Invalid expense type' });
    }
    if (updates.amount !== undefined && (!Number.isFinite(Number(updates.amount)) || Number(updates.amount) <= 0)) {
      return res.status(400).json({ success: false, message: 'Expense amount must be greater than zero' });
    }
    if (updates.taxRate !== undefined && (!Number.isFinite(Number(updates.taxRate)) || Number(updates.taxRate) < 0 || Number(updates.taxRate) > 100)) {
      return res.status(400).json({ success: false, message: 'Tax rate must be between 0 and 100' });
    }

    const recurrenceChanged = hasRecurringScheduleChanged(expense, updates);
    Object.assign(expense, updates);
    expense.expenseType = inferExpenseType(expense.category, expense.relatedDeal, updates.expenseType || expense.expenseType);
    if (recurrenceChanged) {
      Object.assign(expense, getRecurringScheduleFields({
        isRecurring: normalizeRecurringFlag(expense.isRecurring),
        recurringFrequency: expense.recurringFrequency,
        date: expense.date,
      }));
    }
    if (updates.status === 'approved' && !expense.approvedBy) {
      expense.approvedBy = req.user._id;
    }
    expense.updatedAt = new Date();
    await expense.save();

    await logActivity(req.user._id, 'update', 'finance', 'Expense', expense._id, updates, req.ip);

    res.status(200).json({
      success: true,
      data: expense,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete expense
// @route   DELETE /api/finance/expenses/:id
// @access  Private
exports.deleteExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const expense = await Expense.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: 'Expense not found',
      });
    }

    await expense.deleteOne();

    await logActivity(req.user._id, 'delete', 'finance', 'Expense', expense._id, null, req.ip);

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all clients for dropdown
// @route   GET /api/finance/clients
// @access  Private
exports.getClients = async (req, res) => {
  try {
    const filter = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'client');
    const clients = await Client.find(filter).select('name company email gstin pan stateCode address').sort({ name: 1 });
    res.status(200).json({
      success: true,
      count: clients.length,
      data: clients,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Parse uploaded PDF invoice and extract structured GST invoice preview
// @route   POST /api/finance/invoices/parse-pdf
// @access  Private
exports.parseInvoicePDF = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: 'Please upload a valid PDF invoice file' });
    }

    const parsed = await parseInvoicePdfBuffer(req.file.buffer, req.file.originalname);
    const company = await resolveSellerCompany(req.user);
    const sellerPreview = resolveSellerDetails(company);

    // Try matching existing client by GSTIN or Company/Name within tenant
    let matchedClient = null;
    if (parsed.billedTo?.gstin) {
      matchedClient = await Client.findOne(
        await applyTenantScope({ gstin: new RegExp(`^${escapeRegex(parsed.billedTo.gstin)}$`, 'i') }, req.user, 'client')
      ).select('name company email gstin').lean();
    }
    if (!matchedClient && parsed.billedTo?.name) {
      const escaped = escapeRegex(parsed.billedTo.name);
      matchedClient = await Client.findOne(
        await applyTenantScope({
          $or: [
            { company: new RegExp(`^${escaped}$`, 'i') },
            { name: new RegExp(`^${escaped}$`, 'i') },
          ],
        }, req.user, 'default')
      ).select('name company email gstin').lean();
    }

    res.status(200).json({
      success: true,
      data: {
        parsed,
        matchedClient: matchedClient || null,
        sellerPreview,
      },
    });
  } catch (error) {
    console.error('Error parsing PDF invoice:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Could not parse the uploaded PDF file',
    });
  }
};

// @desc    Import parsed PDF invoice into CRM and generate GST Tax Invoice PDF
// @route   POST /api/finance/invoices/import-pdf
// @access  Private
exports.importInvoicePDF = async (req, res) => {
  try {
    let payload = req.body || {};
    if (req.file && req.file.buffer && (!payload.items || !payload.billedTo)) {
      const parsed = await parseInvoicePdfBuffer(req.file.buffer, req.file.originalname);
      payload = { ...parsed, ...payload };
    }

    const companyId = await getTenantCompanyId(req.user);
    const billedTo = payload.billedTo || {};
    const shippedTo = payload.shippedTo || {};
    const buyerName = (billedTo.name || payload.clientName || 'Imported Client').trim();

    // Resolve or auto-create CRM Client within tenant
    let clientDoc = null;
    if (payload.client && mongoose.isValidObjectId(payload.client)) {
      clientDoc = await Client.findOne(await applyTenantScope({ _id: payload.client }, req.user, 'client'));
    }
    if (!clientDoc && billedTo.gstin) {
      clientDoc = await Client.findOne(
        await applyTenantScope({ gstin: new RegExp(`^${escapeRegex(billedTo.gstin)}$`, 'i') }, req.user, 'client')
      );
    }
    if (!clientDoc && buyerName) {
      const escaped = escapeRegex(buyerName);
      clientDoc = await Client.findOne(
        await applyTenantScope({
          $or: [{ company: new RegExp(`^${escaped}$`, 'i') }, { name: new RegExp(`^${escaped}$`, 'i') }],
        }, req.user, 'default')
      );
    }
    if (!clientDoc) {
      clientDoc = await Client.create({
        company: companyId || null,
        name: buyerName,
        email: payload.clientEmail || '',
        gstin: billedTo.gstin || '',
        pan: billedTo.pan || '',
        stateCode: billedTo.stateCode || '',
        address: {
          street: billedTo.address || '',
          state: billedTo.state || '',
          country: 'India',
        },
        status: 'active',
        createdBy: req.user._id,
      });
    }

    const financials = computeInvoiceFinancials(payload);
    let invoiceNumber = String(payload.invoiceNumber || '').trim();
    const numScope = companyId ? { company: companyId, invoiceNumber } : { company: null, invoiceNumber };
    if (!invoiceNumber) {
      invoiceNumber = await nextInvoiceNumber(companyId);
    } else if (await Invoice.exists(numScope)) {
      invoiceNumber = `${invoiceNumber}-IMP-${Date.now().toString().slice(-4)}`;
    }

    const invoice = await Invoice.create({
      company: companyId || null,
      invoiceNumber,
      client: clientDoc._id,
      issueDate: payload.issueDate ? new Date(payload.issueDate) : new Date(),
      dueDate: payload.dueDate ? new Date(payload.dueDate) : new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
      items: Array.isArray(payload.items) ? payload.items : [],
      poNumber: payload.poNumber || '',
      poDate: payload.poDate ? new Date(payload.poDate) : null,
      vendorCode: payload.vendorCode || '',
      project: payload.project || '',
      billedTo: {
        name: billedTo.name || buyerName,
        address: billedTo.address || '',
        state: billedTo.state || '',
        stateCode: billedTo.stateCode || '',
        gstin: billedTo.gstin || '',
        pan: billedTo.pan || '',
      },
      shippedTo: {
        name: shippedTo.name || billedTo.name || buyerName,
        address: shippedTo.address || billedTo.address || '',
        state: shippedTo.state || billedTo.state || '',
        stateCode: shippedTo.stateCode || billedTo.stateCode || '',
        gstin: shippedTo.gstin || billedTo.gstin || '',
      },
      gstDetails: payload.gstDetails || {},
      terms: payload.terms || '',
      notes: payload.notes || '',
      status: payload.status || 'draft',
      importedFromPdf: {
        originalFilename: payload.originalFilename || req.file?.originalname || 'imported.pdf',
        importedAt: new Date(),
      },
      ...financials,
      createdBy: req.user._id,
    });

    const company = await resolveSellerCompany(req.user);
    const pdfResult = await generateGstTaxInvoicePDF(invoice, clientDoc, company);
    invoice.pdfUrl = pdfResult.url;
    await invoice.save();

    await invoice.populate('client');
    await logActivity(req.user._id, 'create', 'finance', 'Invoice', invoice._id, { source: 'pdf_import', originalFilename: invoice.importedFromPdf?.originalFilename }, req.ip);

    res.status(201).json({
      success: true,
      message: 'Invoice imported and converted to GST Tax Invoice PDF successfully',
      data: invoice,
      pdfUrl: pdfResult.url,
    });
  } catch (error) {
    console.error('Error importing PDF invoice:', error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to import invoice',
    });
  }
};

// @desc    Generate GST Tax Invoice PDF for invoice
// @route   POST /api/finance/invoices/:id/generate-pdf
// @access  Private
exports.generatePDF = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const invoice = await Invoice.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'))
      .populate('client')
      .populate('createdBy', 'name email company');

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    const company = await resolveSellerCompany(invoice.createdBy || req.user);
    const pdfResult = await generateGstTaxInvoicePDF(invoice, invoice.client || {}, company);

    invoice.pdfUrl = pdfResult.url;
    invoice.updatedAt = new Date();
    await invoice.save();

    res.status(200).json({
      success: true,
      message: 'GST Tax Invoice PDF generated successfully',
      data: {
        pdfUrl: pdfResult.url,
        url: pdfResult.url,
        fileName: pdfResult.fileName,
      },
    });
  } catch (error) {
    console.error('Error generating Tax Invoice PDF:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Send invoice via email
// @route   POST /api/finance/invoices/:id/send-email
// @access  Private
exports.sendEmail = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const invoice = await Invoice.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));
    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }
    res.status(200).json({
      success: true,
      message: 'Email sent successfully (simulation)'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Update invoice status
// @route   PUT /api/finance/invoices/:id/status
// @access  Private
exports.updateStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id' });
    }
    const { status } = req.body || {};
    const invoice = await Invoice.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default'),
      { status },
      { new: true, runValidators: true }
    );

    if (!invoice) {
      return res.status(404).json({ success: false, message: 'Invoice not found' });
    }

    await logActivity(req.user._id, 'update', 'finance', 'Invoice Status', invoice._id, { status }, req.ip);

    res.status(200).json({
      success: true,
      data: invoice
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
