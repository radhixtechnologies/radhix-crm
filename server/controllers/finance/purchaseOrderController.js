const mongoose = require('mongoose');
const PurchaseOrder = require('../../models/PurchaseOrder');
const Expense = require('../../models/Expense');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const computeTotals = (items = []) => {
  let subtotal = 0;
  let taxTotal = 0;
  const normalized = (Array.isArray(items) ? items : []).map((it) => {
    const qty = Math.max(0, Number(it.quantity) || 0);
    const rate = Math.max(0, Number(it.rate) || 0);
    const taxRate = Math.max(0, Number(it.taxRate) || 0);
    const lineSub = qty * rate;
    const lineTax = (lineSub * taxRate) / 100;
    subtotal += lineSub;
    taxTotal += lineTax;
    return {
      name: String(it.name || 'Item').trim(),
      quantity: qty,
      rate,
      taxRate,
      amount: Math.round((lineSub + lineTax) * 100) / 100,
    };
  });
  return {
    items: normalized,
    subtotal: Math.round(subtotal * 100) / 100,
    taxTotal: Math.round(taxTotal * 100) / 100,
    total: Math.round((subtotal + taxTotal) * 100) / 100,
  };
};

exports.getPurchaseOrders = async (req, res) => {
  try {
    const base = { isDeleted: { $ne: true } };
    if (req.query.status) base.status = req.query.status;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      base.$or = [{ poNumber: rx }, { vendorName: rx }, { vendorGstin: rx }];
    }
    const query = await applyTenantScope(base, req.user, 'default');
    const orders = await PurchaseOrder.find(query).sort({ createdAt: -1 }).limit(200).lean();
    const summary = orders.reduce(
      (acc, po) => {
        acc.count += 1;
        acc.totalValue += Number(po.total) || 0;
        if (['approved', 'received'].includes(po.status)) acc.approvedValue += Number(po.total) || 0;
        if (po.status === 'draft' || po.status === 'sent') acc.openCount += 1;
        return acc;
      },
      { count: 0, openCount: 0, totalValue: 0, approvedValue: 0 }
    );
    res.json({ success: true, data: orders, summary });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPurchaseOrder = async (req, res) => {
  try {
    const { vendorName, vendorEmail, vendorPhone, vendorGstin, orderDate, expectedDate, status, notes, items } = req.body || {};
    if (!vendorName || !String(vendorName).trim()) {
      return res.status(400).json({ success: false, message: 'Vendor name is required' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const count = await PurchaseOrder.countDocuments(companyId ? { company: companyId } : {});
    const poNumber = `PO-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const totals = computeTotals(items);

    const po = await PurchaseOrder.create({
      poNumber,
      vendorName: String(vendorName).trim(),
      vendorEmail: String(vendorEmail || '').trim(),
      vendorPhone: String(vendorPhone || '').trim(),
      vendorGstin: String(vendorGstin || '').trim().toUpperCase(),
      orderDate: orderDate ? new Date(orderDate) : new Date(),
      expectedDate: expectedDate ? new Date(expectedDate) : null,
      status: ['draft', 'sent', 'approved', 'received', 'cancelled'].includes(status) ? status : 'draft',
      notes: String(notes || '').trim(),
      ...totals,
      company: companyId || null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Purchase Order ${po.poNumber} created!`, data: po });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updatePurchaseOrder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid PO id' });
    const scoped = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'default');
    const po = await PurchaseOrder.findOne(scoped);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });

    const { vendorName, vendorEmail, vendorPhone, vendorGstin, expectedDate, status, notes, items } = req.body || {};
    if (vendorName !== undefined) po.vendorName = String(vendorName).trim();
    if (vendorEmail !== undefined) po.vendorEmail = String(vendorEmail).trim();
    if (vendorPhone !== undefined) po.vendorPhone = String(vendorPhone).trim();
    if (vendorGstin !== undefined) po.vendorGstin = String(vendorGstin).trim().toUpperCase();
    if (expectedDate !== undefined) po.expectedDate = expectedDate ? new Date(expectedDate) : null;
    if (status && ['draft', 'sent', 'approved', 'received', 'cancelled'].includes(status)) po.status = status;
    if (notes !== undefined) po.notes = String(notes).trim();
    if (Array.isArray(items)) {
      const totals = computeTotals(items);
      po.items = totals.items;
      po.subtotal = totals.subtotal;
      po.taxTotal = totals.taxTotal;
      po.total = totals.total;
    }
    await po.save();
    res.json({ success: true, message: `Purchase Order ${po.poNumber} updated.`, data: po });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePurchaseOrder = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid PO id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const po = await PurchaseOrder.findOneAndUpdate(scoped, { $set: { isDeleted: true } }, { new: true });
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });
    res.json({ success: true, message: `Purchase Order ${po.poNumber} deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.convertPoToExpense = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid PO id' });
    const scoped = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'default');
    const po = await PurchaseOrder.findOne(scoped);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });
    if (po.convertedExpenseId) {
      return res.status(409).json({ success: false, message: 'This PO is already converted to an Expense bill.' });
    }
    const expense = await Expense.create({
      title: `Vendor Bill — ${po.poNumber} (${po.vendorName})`,
      category: 'vendor',
      amount: po.subtotal || po.total,
      tax: po.taxTotal || 0,
      total: po.total,
      vendor: po.vendorName,
      date: new Date(),
      status: 'pending',
      description: po.notes || `Generated from Purchase Order ${po.poNumber}`,
      company: po.company || null,
      createdBy: req.user._id,
    });
    po.convertedExpenseId = expense._id;
    po.status = 'received';
    await po.save();
    res.status(201).json({ success: true, message: `Expense bill created from ${po.poNumber}!`, data: { po, expense } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
