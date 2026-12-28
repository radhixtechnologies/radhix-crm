const crypto = require('crypto');
const mongoose = require('mongoose');
const PurchaseOrder = require('../models/PurchaseOrder');
const RfqRequest = require('../models/RfqRequest');
const Company = require('../models/Company');
const { getTenantCompanyId, isSuperAdminUser } = require('../utils/tenantHelper');

// Pure helper exported for unit testing
const computeVendorRfqTotal = ({ quantity = 1, unitPrice = 0, taxRate = 18 } = {}) => {
  const qty = Math.max(0, Number(quantity) || 0);
  const price = Math.max(0, Number(unitPrice) || 0);
  const tax = Math.min(50, Math.max(0, Number(taxRate) || 0));
  const sub = qty * price;
  return Math.round((sub + (sub * tax) / 100) * 100) / 100;
};

exports.computeVendorRfqTotal = computeVendorRfqTotal;

const buildShareToken = () => crypto.randomBytes(16).toString('hex');

// -------- AUTHENTICATED LINK GENERATORS --------
exports.createPoShareLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid PO id' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const filter = {
      _id: req.params.id,
      isDeleted: { $ne: true },
      ...(!isSuperAdminUser(req.user) && companyId ? { company: companyId } : {}),
    };
    const po = await PurchaseOrder.findOne(filter);
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order not found' });

    if (!po.publicToken) po.publicToken = buildShareToken();
    if (po.status === 'draft') po.status = 'sent';
    await po.save();

    res.json({
      success: true,
      token: po.publicToken,
      sharePath: `/vendor-portal/po/${po.publicToken}`,
      message: 'Vendor PO portal link ready!',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.createRfqShareLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid RFQ id' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const filter = {
      _id: req.params.id,
      ...(!isSuperAdminUser(req.user) && companyId ? { company: companyId } : {}),
    };
    const rfq = await RfqRequest.findOne(filter);
    if (!rfq) return res.status(404).json({ success: false, message: 'RFQ not found' });

    if (!rfq.publicToken) rfq.publicToken = buildShareToken();
    await rfq.save();

    res.json({
      success: true,
      token: rfq.publicToken,
      sharePath: `/vendor-portal/rfq/${rfq.publicToken}`,
      message: 'Vendor RFQ quote link ready!',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// -------- PUBLIC TOKEN-SCOPED VENDOR PORTAL --------
exports.getPublicVendorDocument = async (req, res) => {
  try {
    const { kind, token } = req.params;
    if (!token || token.length < 16) {
      return res.status(404).json({ success: false, message: 'Invalid vendor link' });
    }

    if (kind === 'po') {
      const po = await PurchaseOrder.findOne({ publicToken: token, isDeleted: { $ne: true } })
        .select('poNumber vendorName vendorEmail vendorPhone vendorGstin orderDate expectedDate status items subtotal taxTotal total notes vendorStatus vendorNote vendorRespondedAt company')
        .lean();
      if (!po) return res.status(404).json({ success: false, message: 'Purchase Order link expired or invalid' });
      const company = po.company
        ? await Company.findById(po.company).select('name logo email phone gstin').lean()
        : null;
      return res.json({ success: true, data: { kind: 'po', doc: po, company } });
    }

    if (kind === 'rfq') {
      const rfq = await RfqRequest.findOne({ publicToken: token })
        .select('rfqNumber title itemName quantity neededBy status quotes company')
        .lean();
      if (!rfq) return res.status(404).json({ success: false, message: 'RFQ link expired or invalid' });
      const company = rfq.company
        ? await Company.findById(rfq.company).select('name logo email phone gstin').lean()
        : null;
      return res.json({
        success: true,
        data: {
          kind: 'rfq',
          doc: {
            rfqNumber: rfq.rfqNumber,
            title: rfq.title,
            itemName: rfq.itemName,
            quantity: rfq.quantity,
            neededBy: rfq.neededBy,
            status: rfq.status,
            quotesCount: (rfq.quotes || []).length,
          },
          company,
        },
      });
    }

    return res.status(400).json({ success: false, message: 'Unsupported portal link type' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.respondPublicPo = async (req, res) => {
  try {
    const { token } = req.params;
    const { vendorStatus, note = '' } = req.body || {};
    if (!['accepted', 'rejected', 'dispatched'].includes(vendorStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid vendor response status' });
    }
    const po = await PurchaseOrder.findOne({ publicToken: token, isDeleted: { $ne: true } });
    if (!po) return res.status(404).json({ success: false, message: 'Purchase Order link not found' });

    po.vendorStatus = vendorStatus;
    po.vendorNote = String(note || '').trim().slice(0, 500);
    po.vendorRespondedAt = new Date();
    if (vendorStatus === 'accepted' && po.status === 'sent') po.status = 'approved';
    await po.save();

    res.json({ success: true, data: { vendorStatus: po.vendorStatus, status: po.status }, message: `PO marked ${vendorStatus}!` });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.submitPublicRfqQuote = async (req, res) => {
  try {
    const { token } = req.params;
    const { vendorName, vendorEmail = '', vendorPhone = '', unitPrice, taxRate = 18, deliveryDays = 7, terms = '' } = req.body || {};
    if (!vendorName || Number(unitPrice) <= 0) {
      return res.status(400).json({ success: false, message: 'Vendor name and valid unit price are required' });
    }
    const rfq = await RfqRequest.findOne({ publicToken: token });
    if (!rfq) return res.status(404).json({ success: false, message: 'RFQ link not found' });
    if (rfq.status !== 'open') {
      return res.status(400).json({ success: false, message: 'This RFQ is no longer accepting quotes' });
    }

    const totalAmount = computeVendorRfqTotal({ quantity: rfq.quantity, unitPrice, taxRate });
    rfq.quotes.push({
      vendorName: String(vendorName).trim(),
      vendorEmail: String(vendorEmail || '').trim(),
      vendorPhone: String(vendorPhone || '').trim(),
      unitPrice: Number(unitPrice),
      taxRate: Number(taxRate) || 18,
      deliveryDays: Math.max(0, Number(deliveryDays) || 7),
      terms: String(terms || '').trim(),
      totalAmount,
      submittedAt: new Date(),
    });
    await rfq.save();

    res.status(201).json({ success: true, data: { totalAmount }, message: 'Your quote has been submitted successfully!' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
