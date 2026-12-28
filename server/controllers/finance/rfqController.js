const mongoose = require('mongoose');
const RfqRequest = require('../../models/RfqRequest');
const PurchaseOrder = require('../../models/PurchaseOrder');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const computeQuoteTotal = (unitPrice, quantity, taxRate = 18) => {
  const subtotal = (Number(unitPrice) || 0) * (Number(quantity) || 0);
  const tax = Math.round(((subtotal * (Number(taxRate) || 0)) / 100) * 100) / 100;
  return { subtotal: Math.round(subtotal * 100) / 100, tax, total: Math.round((subtotal + tax) * 100) / 100 };
};

exports.computeQuoteTotal = computeQuoteTotal;

exports.listRfqs = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const rfqs = await RfqRequest.find(scope).sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: rfqs });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRfq = async (req, res) => {
  try {
    const { title, itemName, quantity, neededBy = null } = req.body || {};
    if (!title || !itemName || Number(quantity) <= 0) {
      return res.status(400).json({ success: false, message: 'RFQ title, item name, and positive quantity are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const rfqNumber = `RFQ-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const doc = await RfqRequest.create({
      company: companyId || null,
      rfqNumber,
      title: String(title).trim(),
      itemName: String(itemName).trim(),
      quantity: Number(quantity),
      neededBy: neededBy ? new Date(neededBy) : null,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `RFQ ${rfqNumber} created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.addQuote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid RFQ id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const rfq = await RfqRequest.findOne(scoped);
    if (!rfq) return res.status(404).json({ success: false, message: 'RFQ not found.' });
    const { vendorName, vendorEmail = '', vendorPhone = '', unitPrice, taxRate = 18, deliveryDays = 7, terms = '' } = req.body || {};
    if (!vendorName || Number(unitPrice) <= 0) {
      return res.status(400).json({ success: false, message: 'Vendor name and positive unit price are required.' });
    }
    const { total } = computeQuoteTotal(unitPrice, rfq.quantity, taxRate);
    rfq.quotes.push({
      vendorName: String(vendorName).trim(),
      vendorEmail: String(vendorEmail).trim(),
      vendorPhone: String(vendorPhone).trim(),
      unitPrice: Number(unitPrice),
      taxRate: Number(taxRate) || 0,
      deliveryDays: Math.max(0, Number(deliveryDays) || 0),
      terms: String(terms || '').trim(),
      totalAmount: total,
    });
    await rfq.save();
    res.status(201).json({ success: true, message: `Quote from ${vendorName} added!`, data: rfq });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.awardQuote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(req.params.quoteId)) {
      return res.status(400).json({ success: false, message: 'Invalid RFQ or quote id.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const rfq = await RfqRequest.findOne(scoped);
    if (!rfq) return res.status(404).json({ success: false, message: 'RFQ not found.' });
    const quote = rfq.quotes.id(req.params.quoteId);
    if (!quote) return res.status(404).json({ success: false, message: 'Quote not found.' });

    const { subtotal, tax, total } = computeQuoteTotal(quote.unitPrice, rfq.quantity, quote.taxRate);
    const poNumber = `PO-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`;
    const po = await PurchaseOrder.create({
      poNumber,
      vendorName: quote.vendorName,
      vendorEmail: quote.vendorEmail || '',
      vendorPhone: quote.vendorPhone || '',
      expectedDate: rfq.neededBy || null,
      status: 'approved',
      items: [{ name: rfq.itemName, quantity: rfq.quantity, rate: quote.unitPrice, taxRate: quote.taxRate, amount: subtotal }],
      subtotal,
      taxTotal: tax,
      total,
      notes: `Auto-generated from ${rfq.rfqNumber} (${rfq.title})`,
      company: rfq.company || null,
      createdBy: req.user._id,
    });

    rfq.status = 'awarded';
    rfq.awardedQuoteId = quote._id;
    rfq.awardedVendorName = quote.vendorName;
    rfq.convertedPurchaseOrder = po._id;
    await rfq.save();

    res.json({ success: true, message: `Awarded to ${quote.vendorName} & PO ${poNumber} created!`, data: { rfq, purchaseOrder: po } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRfq = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await RfqRequest.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'RFQ not found.' });
    res.json({ success: true, message: 'RFQ deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
