const mongoose = require('mongoose');
const Deal = require('../models/Deal');
const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Payroll = require('../models/Payroll');
const logActivity = require('../utils/activityLogger');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const {
  getRecurringScheduleFields,
  hasRecurringScheduleChanged,
  normalizeRecurringFlag,
} = require('../utils/expenseRecurrence');

const ACTIVE_EXPENSE_STATUSES = new Set(['approved', 'paid']);
const PENDING_EXPENSE_STATUSES = new Set(['pending']);
const OFFICE_CATEGORIES = new Set([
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

const resolveExpenseType = (exp) => {
  if (exp?.relatedDeal) return 'deal';
  const explicit = String(exp?.expenseType || '').trim().toLowerCase();
  if (['office', 'deal', 'operational'].includes(explicit)) return explicit;
  return OFFICE_CATEGORIES.has(exp?.category) ? 'office' : 'operational';
};

const normalizeStatus = (val) => String(val || '').trim().toLowerCase();

const getNetPaymentAmount = (payment) => {
  if (!payment || normalizeStatus(payment.status) === 'refunded') return 0;
  return Math.max(0, (Number(payment.amount) || 0) - (Number(payment.refundedAmount) || 0));
};

const getExpenseTotal = (expense) => {
  if (!expense) return 0;
  const amount = Number(expense.amount) || 0;
  const tax = Number(expense.tax) || (amount * (Number(expense.taxRate) || 0)) / 100;
  return Number(expense.total) > 0 ? Number(expense.total) : amount + tax;
};

const parseDateBounds = (startDate, endDate) => {
  const bounds = {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) {
      start.setHours(0, 0, 0, 0);
      bounds.$gte = start;
    }
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      bounds.$lte = end;
    }
  }
  return Object.keys(bounds).length > 0 ? bounds : null;
};

const withAnd = (baseScope, extra) => {
  const clean = baseScope && Object.keys(baseScope).length > 0 ? baseScope : null;
  if (!clean) return extra;
  return { $and: [clean, extra] };
};

const isWithinBounds = (value, bounds) => {
  if (!bounds) return true;
  if (!value) return false;
  const ts = new Date(value).getTime();
  if (Number.isNaN(ts)) return false;
  if (bounds.$gte && ts < bounds.$gte.getTime()) return false;
  if (bounds.$lte && ts > bounds.$lte.getTime()) return false;
  return true;
};

// @desc    Get Super Admin Cashflow, Fixed Deals Collections & Expenses Overview
// @route   GET /api/dashboard/superadmin/cashflow
// @access  Private (Super Admin)
exports.getSuperAdminCashflow = async (req, res) => {
  try {
    const { startDate, endDate, search, dealId, expenseStatus, expenseCategory, expenseType } = req.query || {};
    const dateBounds = parseDateBounds(startDate, endDate);

    if (dealId && !mongoose.isValidObjectId(dealId)) {
      return res.status(400).json({ success: false, message: 'Invalid deal id' });
    }

    const [dealBaseScope, invoiceBaseScope, paymentBaseScope, expenseBaseScope, payrollBaseScope] = await Promise.all([
      applyTenantScope({ isDeleted: { $ne: true }, $or: [{ stage: 'closed-won' }, { status: 'won' }] }, req.user, 'deal'),
      applyTenantScope({}, req.user, 'default'),
      applyTenantScope({}, req.user, 'default'),
      applyTenantScope({}, req.user, 'default'),
      applyTenantScope({ status: { $in: ['processed', 'paid'] } }, req.user, 'attendance'),
    ]);

    const paymentFilter = dateBounds ? withAnd(paymentBaseScope, { paidAt: dateBounds }) : paymentBaseScope;
    const expenseFilter = dateBounds ? withAnd(expenseBaseScope, { date: dateBounds }) : expenseBaseScope;

    const [closedDeals, invoices, payments, expenses, payrolls] = await Promise.all([
      Deal.find(dealBaseScope)
        .populate('client', 'name company email phone')
        .populate('assignedTo', 'name email')
        .sort({ wonDate: -1, updatedAt: -1 })
        .lean(),
      Invoice.find(invoiceBaseScope)
        .populate('client', 'name company')
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find(paymentFilter)
        .populate({
          path: 'invoice',
          select: 'invoiceNumber relatedDeal total amountPaid balanceDue status client',
          populate: { path: 'client', select: 'name company' },
        })
        .populate('relatedDeal', 'title contactName company value stage status')
        .populate('client', 'name company')
        .populate('createdBy', 'name email')
        .sort({ paidAt: -1, createdAt: -1 })
        .lean(),
      Expense.find(expenseFilter)
        .populate('relatedDeal', 'title contactName company value stage status')
        .populate('paidBy', 'employeeId')
        .populate('approvedBy', 'name email')
        .populate('createdBy', 'name email')
        .sort({ date: -1, createdAt: -1 })
        .lean(),
      Payroll.find(payrollBaseScope)
        .select('netSalary grossSalary status paidAt updatedAt createdAt month year')
        .lean(),
    ]);

    // Index recorded payments per invoice to avoid double-counting manual invoice.amountPaid
    const paymentsByInvoiceId = new Map();
    for (const p of payments) {
      const invId = p.invoice?._id ? String(p.invoice._id) : p.invoice ? String(p.invoice) : null;
      if (!invId) continue;
      paymentsByInvoiceId.set(invId, (paymentsByInvoiceId.get(invId) || 0) + getNetPaymentAmount(p));
    }

    const invoicesByDealId = new Map();
    let otherUnrecordedInvoicePaid = 0;
    const closedDealIdSet = new Set(closedDeals.map((d) => String(d._id)));

    for (const inv of invoices) {
      const invId = String(inv._id);
      const recordedOnInv = paymentsByInvoiceId.get(invId) || 0;
      const invPaid = Number(inv.amountPaid) || 0;
      const inRange = isWithinBounds(inv.paymentDate || inv.updatedAt || inv.issueDate, dateBounds);
      const unrecordedGap = inRange ? Math.max(0, invPaid - recordedOnInv) : 0;

      const relDealId = inv.relatedDeal?._id ? String(inv.relatedDeal._id) : inv.relatedDeal ? String(inv.relatedDeal) : null;
      if (relDealId && closedDealIdSet.has(relDealId)) {
        const list = invoicesByDealId.get(relDealId) || [];
        list.push({ ...inv, unrecordedGap });
        invoicesByDealId.set(relDealId, list);
      } else {
        otherUnrecordedInvoicePaid += unrecordedGap;
      }
    }

    // Group payments and expenses by deal
    const paymentsByDealId = new Map();
    let otherInvoicePaymentsTotal = 0;

    for (const p of payments) {
      const net = getNetPaymentAmount(p);
      const directDealId = p.relatedDeal?._id ? String(p.relatedDeal._id) : p.relatedDeal ? String(p.relatedDeal) : null;
      const invoiceDealId = p.invoice?.relatedDeal ? String(p.invoice.relatedDeal) : null;
      const targetDealId = directDealId || invoiceDealId;

      if (targetDealId && closedDealIdSet.has(targetDealId)) {
        const list = paymentsByDealId.get(targetDealId) || [];
        list.push(p);
        paymentsByDealId.set(targetDealId, list);
      } else {
        otherInvoicePaymentsTotal += net;
      }
    }

    const expensesByDealId = new Map();
    for (const exp of expenses) {
      const relDealId = exp.relatedDeal?._id ? String(exp.relatedDeal._id) : exp.relatedDeal ? String(exp.relatedDeal) : null;
      if (relDealId) {
        const list = expensesByDealId.get(relDealId) || [];
        list.push(exp);
        expensesByDealId.set(relDealId, list);
      }
    }

    // Build enriched fixed-deal rows
    const dealRows = closedDeals.map((deal) => {
      const idStr = String(deal._id);
      const linkedInvoices = invoicesByDealId.get(idStr) || [];
      const dealPayments = paymentsByDealId.get(idStr) || [];
      const dealExpenses = expensesByDealId.get(idStr) || [];

      const recordedPaymentTotal = dealPayments.reduce((sum, p) => sum + getNetPaymentAmount(p), 0);
      const unrecordedInvoicePaid = linkedInvoices.reduce((sum, inv) => sum + (inv.unrecordedGap || 0), 0);
      const receivedAmount = recordedPaymentTotal + unrecordedInvoicePaid;

      const dealValue = Number(deal.value) || 0;
      const pendingAmount = Math.max(0, dealValue - receivedAmount);

      const expenseAmount = dealExpenses.reduce((sum, exp) => (
        ACTIVE_EXPENSE_STATUSES.has(normalizeStatus(exp.status)) ? sum + getExpenseTotal(exp) : sum
      ), 0);
      const pendingExpenseAmount = dealExpenses.reduce((sum, exp) => (
        PENDING_EXPENSE_STATUSES.has(normalizeStatus(exp.status)) ? sum + getExpenseTotal(exp) : sum
      ), 0);

      let paymentStatus = 'unpaid';
      if (receivedAmount > 0 && (dealValue === 0 || receivedAmount >= dealValue)) {
        paymentStatus = 'paid';
      } else if (receivedAmount > 0) {
        paymentStatus = 'partial';
      }

      return {
        _id: deal._id,
        title: deal.title || deal.name || 'Closed Deal',
        contactName: deal.contactName || deal.client?.name || '',
        companyName: deal.company || deal.client?.company || '',
        client: deal.client || null,
        assignedTo: deal.assignedTo || null,
        currency: deal.currency || 'INR',
        wonDate: deal.wonDate || deal.closedDate || deal.updatedAt,
        dealValue,
        receivedAmount,
        pendingAmount,
        expenseAmount,
        pendingExpenseAmount,
        netProfit: receivedAmount - expenseAmount,
        paymentStatus,
        paymentCount: dealPayments.length,
        expenseCount: dealExpenses.length,
        linkedInvoices: linkedInvoices.map((inv) => ({
          _id: inv._id,
          invoiceNumber: inv.invoiceNumber,
          total: inv.total,
          amountPaid: inv.amountPaid || 0,
          balanceDue: Math.max(0, (inv.total || 0) - (inv.amountPaid || 0)),
          status: inv.status,
        })),
        payments: dealPayments,
        expenses: dealExpenses,
      };
    });

    // Global totals (across unfiltered deal list or date-scoped payments/expenses)
    const totalDealValue = dealRows.reduce((sum, d) => sum + d.dealValue, 0);
    const totalDealPaymentReceived = dealRows.reduce((sum, d) => sum + d.receivedAmount, 0);
    const totalPendingFromDeals = dealRows.reduce((sum, d) => sum + d.pendingAmount, 0);
    const otherPaymentReceived = otherInvoicePaymentsTotal + otherUnrecordedInvoicePaid;
    const totalReceived = totalDealPaymentReceived + otherPaymentReceived;

    let totalSpent = 0;
    let dealExpensesTotal = 0;
    let officeOverheadTotal = 0;
    let operationalExpensesTotal = 0;
    let recurringExpensesTotal = 0;
    let pendingExpensesTotal = 0;
    const categoryTotals = new Map();

    for (const exp of expenses) {
      const amt = getExpenseTotal(exp);
      const st = normalizeStatus(exp.status);
      const scope = resolveExpenseType(exp);
      if (ACTIVE_EXPENSE_STATUSES.has(st)) {
        totalSpent += amt;
        if (scope === 'deal') dealExpensesTotal += amt;
        else if (scope === 'office') officeOverheadTotal += amt;
        else operationalExpensesTotal += amt;
        if (exp.isRecurring) recurringExpensesTotal += amt;

        const cat = exp.category || 'other';
        const existingCat = categoryTotals.get(cat) || { category: cat, total: 0, count: 0 };
        existingCat.total += amt;
        existingCat.count += 1;
        categoryTotals.set(cat, existingCat);
      } else if (PENDING_EXPENSE_STATUSES.has(st)) {
        pendingExpensesTotal += amt;
      }
    }

    const generalExpensesTotal = Math.max(0, totalSpent - dealExpensesTotal);
    const payrollPaidTotal = (payrolls || []).reduce((sum, pr) => {
      const prDate = pr.paidAt || pr.updatedAt || pr.createdAt;
      if (!isWithinBounds(prDate, dateBounds)) return sum;
      return sum + (Number(pr.netSalary) || Number(pr.grossSalary) || 0);
    }, 0);

    const netBalance = totalReceived - totalSpent;
    const netAfterPayroll = totalReceived - totalSpent - payrollPaidTotal;
    const categoryBreakdown = Array.from(categoryTotals.values()).sort((a, b) => b.total - a.total);

    // 6-month trend
    const now = new Date();
    const monthlyCashflow = [];
    for (let i = 5; i >= 0; i--) {
      const monthStart = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      const label = monthStart.toLocaleDateString('en-US', { month: 'short' });

      const monthReceived = payments.reduce((sum, p) => {
        const dt = new Date(p.paidAt || p.createdAt);
        return dt >= monthStart && dt < monthEnd ? sum + getNetPaymentAmount(p) : sum;
      }, 0);

      const monthSpent = expenses.reduce((sum, exp) => {
        if (!ACTIVE_EXPENSE_STATUSES.has(normalizeStatus(exp.status))) return sum;
        const dt = new Date(exp.date || exp.createdAt);
        return dt >= monthStart && dt < monthEnd ? sum + getExpenseTotal(exp) : sum;
      }, 0);

      monthlyCashflow.push({
        month: label,
        received: monthReceived,
        spent: monthSpent,
        net: monthReceived - monthSpent,
      });
    }

    // Apply optional UI filters to returned tables without corrupting top summary
    const needle = typeof search === 'string' ? search.trim().toLowerCase() : '';
    const filteredDeals = dealRows.filter((d) => {
      if (dealId && String(d._id) !== String(dealId)) return false;
      if (!needle) return true;
      return (
        String(d.title || '').toLowerCase().includes(needle) ||
        String(d.contactName || '').toLowerCase().includes(needle) ||
        String(d.companyName || '').toLowerCase().includes(needle)
      );
    });

    const filteredExpenses = expenses
      .map((exp) => ({ ...exp, expenseType: resolveExpenseType(exp) }))
      .filter((exp) => {
        if (dealId && String(exp.relatedDeal?._id || exp.relatedDeal || '') !== String(dealId)) return false;
        if (expenseStatus && normalizeStatus(exp.status) !== normalizeStatus(expenseStatus)) return false;
        if (expenseCategory && String(exp.category || '').toLowerCase() !== String(expenseCategory).toLowerCase()) return false;
        if (expenseType && exp.expenseType !== normalizeStatus(expenseType)) return false;
        if (!needle) return true;
        return (
          String(exp.title || '').toLowerCase().includes(needle) ||
          String(exp.vendor || '').toLowerCase().includes(needle) ||
          String(exp.category || '').toLowerCase().includes(needle) ||
          String(exp.reference || '').toLowerCase().includes(needle) ||
          String(exp.relatedDeal?.title || '').toLowerCase().includes(needle)
        );
      });

    const filteredPayments = payments.filter((p) => {
      const pDealId = String(p.relatedDeal?._id || p.relatedDeal || p.invoice?.relatedDeal || '');
      if (dealId && pDealId !== String(dealId)) return false;
      if (!needle) return true;
      return (
        String(p.relatedDeal?.title || '').toLowerCase().includes(needle) ||
        String(p.invoice?.invoiceNumber || '').toLowerCase().includes(needle) ||
        String(p.client?.name || p.invoice?.client?.name || '').toLowerCase().includes(needle) ||
        String(p.reference || '').toLowerCase().includes(needle) ||
        String(p.method || '').toLowerCase().includes(needle)
      );
    });

    res.status(200).json({
      success: true,
      data: {
        summary: {
          totalFixedDeals: closedDeals.length,
          totalDealValue,
          totalDealPaymentReceived,
          otherPaymentReceived,
          totalReceived,
          totalPendingFromDeals,
          totalSpent,
          dealExpensesTotal,
          officeOverheadTotal,
          operationalExpensesTotal,
          generalExpensesTotal,
          recurringExpensesTotal,
          pendingExpensesTotal,
          payrollPaidTotal,
          netBalance,
          netAfterPayroll,
        },
        categoryBreakdown,
        monthlyCashflow,
        closedDeals: filteredDeals,
        allClosedDealOptions: dealRows.map((d) => ({
          _id: d._id,
          title: d.title,
          companyName: d.companyName || d.contactName,
          dealValue: d.dealValue,
          receivedAmount: d.receivedAmount,
          pendingAmount: d.pendingAmount,
          linkedInvoices: d.linkedInvoices,
        })),
        expenses: filteredExpenses,
        payments: filteredPayments,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Record payment received for a fixed/closed deal
// @route   POST /api/dashboard/superadmin/cashflow/deal-payment
// @access  Private (Super Admin)
exports.recordDealPayment = async (req, res) => {
  try {
    const { dealId, invoiceId, amount, method, paidAt, reference, notes } = req.body || {};
    if (!dealId || !mongoose.isValidObjectId(dealId)) {
      return res.status(400).json({ success: false, message: 'Valid dealId is required' });
    }
    const paymentAmount = Number(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(400).json({ success: false, message: 'Payment amount must be greater than zero' });
    }

    const deal = await Deal.findOne(
      await applyTenantScope({ _id: dealId, isDeleted: { $ne: true } }, req.user, 'deal')
    );
    if (!deal) {
      return res.status(404).json({ success: false, message: 'Deal not found' });
    }

    const fallbackCompany = await getTenantCompanyId(req.user);
    const paymentCompany = deal.tenantCompany || fallbackCompany || null;
    const effectiveDate = paidAt ? new Date(paidAt) : new Date();

    let linkedInvoice = null;
    if (invoiceId) {
      if (!mongoose.isValidObjectId(invoiceId)) {
        return res.status(400).json({ success: false, message: 'Invalid invoice id' });
      }
      linkedInvoice = await Invoice.findOne(await applyTenantScope({ _id: invoiceId }, req.user, 'default'));
      if (!linkedInvoice) {
        return res.status(404).json({ success: false, message: 'Invoice not found' });
      }
      const remainingBalance = Math.max(0, (Number(linkedInvoice.total) || 0) - (Number(linkedInvoice.amountPaid) || 0));
      if (paymentAmount > remainingBalance) {
        return res.status(400).json({
          success: false,
          message: `Payment amount exceeds invoice remaining balance (${remainingBalance})`,
        });
      }
    }

    const payment = await Payment.create({
      company: paymentCompany,
      invoice: linkedInvoice ? linkedInvoice._id : null,
      relatedDeal: deal._id,
      client: linkedInvoice?.client || deal.client || null,
      amount: paymentAmount,
      method: String(method || 'Bank Transfer').trim(),
      reference: String(reference || '').trim(),
      notes: String(notes || '').trim(),
      paidAt: effectiveDate,
      createdBy: req.user._id,
      status: 'completed',
    });

    if (linkedInvoice) {
      linkedInvoice.amountPaid = (Number(linkedInvoice.amountPaid) || 0) + paymentAmount;
      linkedInvoice.balanceDue = Math.max(0, (Number(linkedInvoice.total) || 0) - linkedInvoice.amountPaid);
      linkedInvoice.status = linkedInvoice.balanceDue === 0 ? 'paid' : 'partially-paid';
      linkedInvoice.paymentDate = effectiveDate;
      await linkedInvoice.save();
    }

    await logActivity(req.user._id, 'create', 'finance', 'Payment', payment._id, {
      dealId: deal._id,
      amount: paymentAmount,
    }, req.ip);

    res.status(201).json({ success: true, data: payment });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete / reverse a payment from Super Admin Cashflow
// @route   DELETE /api/dashboard/superadmin/cashflow/deal-payment/:id
// @access  Private (Super Admin)
exports.deleteDealPayment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment id' });
    }
    const payment = await Payment.findOneAndDelete(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default')
    );
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }

    const netAmount = Math.max(0, (Number(payment.amount) || 0) - (Number(payment.refundedAmount) || 0));
    if (payment.invoice && netAmount > 0) {
      const invoice = await Invoice.findById(payment.invoice);
      if (invoice) {
        invoice.amountPaid = Math.max(0, (Number(invoice.amountPaid) || 0) - netAmount);
        invoice.balanceDue = Math.max(0, (Number(invoice.total) || 0) - invoice.amountPaid);
        invoice.status = invoice.balanceDue === 0 ? 'paid' : invoice.amountPaid > 0 ? 'partially-paid' : 'pending';
        await invoice.save();
      }
    }

    await logActivity(req.user._id, 'delete', 'finance', 'Payment', payment._id, null, req.ip);
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Create expense from Super Admin Cashflow Manager
// @route   POST /api/dashboard/superadmin/cashflow/expenses
// @access  Private (Super Admin)
exports.createSuperAdminExpense = async (req, res) => {
  try {
    const payload = { ...(req.body || {}) };
    const amount = Number(payload.amount);
    const taxRate = payload.taxRate === undefined || payload.taxRate === '' ? 0 : Number(payload.taxRate);
    if (!payload.title || !String(payload.title).trim()) {
      return res.status(400).json({ success: false, message: 'Expense title is required' });
    }
    if (!payload.vendor || !String(payload.vendor).trim()) {
      return res.status(400).json({ success: false, message: 'Vendor or payee is required' });
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Expense amount must be greater than zero' });
    }
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) {
      return res.status(400).json({ success: false, message: 'Tax rate must be between 0 and 100' });
    }
    if (payload.isRecurring !== undefined && ![true, false, 'true', 'false'].includes(payload.isRecurring)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring setting' });
    }
    if (payload.relatedDeal && !mongoose.isValidObjectId(payload.relatedDeal)) {
      return res.status(400).json({ success: false, message: 'Invalid deal id' });
    }

    let companyId = await getTenantCompanyId(req.user);
    if (payload.relatedDeal) {
      const deal = await Deal.findOne(
        await applyTenantScope({ _id: payload.relatedDeal, isDeleted: { $ne: true } }, req.user, 'deal')
      ).select('tenantCompany');
      if (!deal) {
        return res.status(404).json({ success: false, message: 'Linked deal not found' });
      }
      if (!companyId && deal.tenantCompany) companyId = deal.tenantCompany;
    }

    const status = normalizeStatus(payload.status || 'approved') || 'approved';
    const category = payload.category || 'other';
    const inferredType = resolveExpenseType({ relatedDeal: payload.relatedDeal, expenseType: payload.expenseType, category });
    const isRecurring = normalizeRecurringFlag(payload.isRecurring);
    const recurringFields = getRecurringScheduleFields({
      isRecurring,
      recurringFrequency: payload.recurringFrequency || 'monthly',
      date: payload.date ? new Date(payload.date) : new Date(),
    });

    const expense = await Expense.create({
      company: companyId || null,
      relatedDeal: payload.relatedDeal || null,
      expenseType: inferredType,
      title: String(payload.title).trim(),
      category,
      vendor: String(payload.vendor).trim(),
      paymentMethod: payload.paymentMethod || 'Bank Transfer',
      reference: String(payload.reference || '').trim(),
      isRecurring,
      ...recurringFields,
      amount,
      taxRate,
      date: payload.date ? new Date(payload.date) : new Date(),
      description: String(payload.description || '').trim(),
      receipt: payload.receipt || undefined,
      status,
      createdBy: req.user._id,
      approvedBy: ACTIVE_EXPENSE_STATUSES.has(status) ? req.user._id : null,
    });

    await logActivity(req.user._id, 'create', 'finance', 'Expense', expense._id, {
      title: expense.title,
      total: expense.total,
      expenseType: expense.expenseType,
      relatedDeal: expense.relatedDeal,
    }, req.ip);

    res.status(201).json({ success: true, data: expense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update expense from Super Admin Cashflow Manager
// @route   PUT /api/dashboard/superadmin/cashflow/expenses/:id
// @access  Private (Super Admin)
exports.updateSuperAdminExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const expense = await Expense.findOne(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default')
    );
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found' });
    }

    const updates = { ...(req.body || {}) };
    const recurrenceChanged = hasRecurringScheduleChanged(expense, updates);
    if (updates.amount !== undefined && (!Number.isFinite(Number(updates.amount)) || Number(updates.amount) <= 0)) {
      return res.status(400).json({ success: false, message: 'Expense amount must be greater than zero' });
    }
    if (updates.taxRate !== undefined && (!Number.isFinite(Number(updates.taxRate)) || Number(updates.taxRate) < 0 || Number(updates.taxRate) > 100)) {
      return res.status(400).json({ success: false, message: 'Tax rate must be between 0 and 100' });
    }
    if (updates.isRecurring !== undefined && ![true, false, 'true', 'false'].includes(updates.isRecurring)) {
      return res.status(400).json({ success: false, message: 'Invalid recurring setting' });
    }
    if (updates.relatedDeal !== undefined) {
      if (updates.relatedDeal && !mongoose.isValidObjectId(updates.relatedDeal)) {
        return res.status(400).json({ success: false, message: 'Invalid deal id' });
      }
      expense.relatedDeal = updates.relatedDeal || null;
    }

    const allowedFields = [
      'title',
      'category',
      'expenseType',
      'vendor',
      'paymentMethod',
      'reference',
      'isRecurring',
      'recurringFrequency',
      'amount',
      'taxRate',
      'date',
      'description',
      'receipt',
      'status',
    ];
    for (const key of allowedFields) {
      if (updates[key] !== undefined) {
        expense[key] = updates[key];
      }
    }
    if (!expense.isRecurring) {
      expense.recurringFrequency = 'none';
      expense.recurringAnchorDate = null;
      expense.recurringSequence = 0;
      expense.nextRecurringDate = null;
    } else if (recurrenceChanged) {
      Object.assign(expense, getRecurringScheduleFields({
        isRecurring: normalizeRecurringFlag(expense.isRecurring),
        recurringFrequency: expense.recurringFrequency,
        date: expense.date,
      }));
    }
    expense.expenseType = resolveExpenseType(expense);

    if (ACTIVE_EXPENSE_STATUSES.has(normalizeStatus(expense.status)) && !expense.approvedBy) {
      expense.approvedBy = req.user._id;
    }
    expense.updatedAt = new Date();
    await expense.save();

    await logActivity(req.user._id, 'update', 'finance', 'Expense', expense._id, updates, req.ip);
    res.status(200).json({ success: true, data: expense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Repeat / clone a recurring office or operational expense for today's billing cycle
// @route   POST /api/dashboard/superadmin/cashflow/expenses/:id/repeat
// @access  Private (Super Admin)
exports.repeatSuperAdminExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const source = await Expense.findOne(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default')
    );
    if (!source) {
      return res.status(404).json({ success: false, message: 'Source expense not found' });
    }

    const nextDate = req.body?.date ? new Date(req.body.date) : new Date();
    const cloned = await Expense.create({
      company: source.company || (await getTenantCompanyId(req.user)) || null,
      relatedDeal: source.relatedDeal || null,
      expenseType: resolveExpenseType(source),
      title: req.body?.title ? String(req.body.title).trim() : source.title,
      category: source.category,
      vendor: source.vendor,
      paymentMethod: source.paymentMethod || 'Bank Transfer',
      reference: String(req.body?.reference || '').trim(),
      isRecurring: false,
      recurringFrequency: 'none',
      amount: Number(req.body?.amount ?? source.amount) || 0,
      taxRate: Number(source.taxRate) || 0,
      date: nextDate,
      description: source.description || '',
      status: normalizeStatus(req.body?.status || 'approved') || 'approved',
      createdBy: req.user._id,
      approvedBy: req.user._id,
    });

    await logActivity(req.user._id, 'create', 'finance', 'Expense', cloned._id, {
      repeatedFrom: source._id,
      title: cloned.title,
    }, req.ip);

    res.status(201).json({ success: true, data: cloned });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Update expense status (approve / paid / reject / pending)
// @route   PATCH /api/dashboard/superadmin/cashflow/expenses/:id/status
// @access  Private (Super Admin)
exports.updateSuperAdminExpenseStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const nextStatus = normalizeStatus(req.body?.status);
    if (!['pending', 'approved', 'paid', 'rejected'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid expense status' });
    }
    const expense = await Expense.findOne(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default')
    );
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found' });
    }

    expense.status = nextStatus;
    if (ACTIVE_EXPENSE_STATUSES.has(nextStatus)) {
      expense.approvedBy = req.user._id;
    }
    expense.updatedAt = new Date();
    await expense.save();

    await logActivity(req.user._id, 'update', 'finance', 'Expense', expense._id, { status: nextStatus }, req.ip);
    res.status(200).json({ success: true, data: expense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete expense from Super Admin Cashflow Manager
// @route   DELETE /api/dashboard/superadmin/cashflow/expenses/:id
// @access  Private (Super Admin)
exports.deleteSuperAdminExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid expense id' });
    }
    const expense = await Expense.findOne(
      await applyTenantScope({ _id: req.params.id }, req.user, 'default')
    );
    if (!expense) {
      return res.status(404).json({ success: false, message: 'Expense not found' });
    }
    await expense.deleteOne();
    await logActivity(req.user._id, 'delete', 'finance', 'Expense', expense._id, null, req.ip);
    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
