const crypto = require('crypto');
const mongoose = require('mongoose');
const DeliveryChallan = require('../models/DeliveryChallan');
const Invoice = require('../models/Invoice');
const Client = require('../models/Client');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const computeChallanTotals = (items = []) => {
  const clean = (Array.isArray(items) ? items : [])
    .filter((i) => i?.name && Number(i?.quantity) > 0)
    .map((i) => {
      const qty = Number(i.quantity) || 0;
      const rate = Math.max(0, Number(i.rate) || 0);
      return {
        name: String(i.name).trim(),
        hsnSac: String(i.hsnSac || '').trim(),
        quantity: qty,
        unit: String(i.unit || 'NOS').trim(),
        rate,
        amount: Math.round(qty * rate * 100) / 100,
      };
    });
  const totalValue = Math.round(clean.reduce((s, i) => s + i.amount, 0) * 100) / 100;
  return { items: clean, totalValue };
};

exports.computeChallanTotals = computeChallanTotals;

exports.listChallans = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const clientScope = await applyTenantScope({}, req.user, 'client');
    const [challans, clients] = await Promise.all([
      DeliveryChallan.find(scope).populate('client', 'name gstin').populate('convertedInvoice', 'invoiceNumber').sort({ createdAt: -1 }).limit(150).lean(),
      Client.find(clientScope).select('name gstin address').sort({ name: 1 }).limit(150).lean(),
    ]);
    res.json({ success: true, data: { challans, clients } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createChallan = async (req, res) => {
  try {
    const {
      clientId = null,
      recipientName = '',
      recipientGstin = '',
      deliveryAddress = '',
      transporterName = '',
      vehicleNumber = '',
      lrNumber = '',
      eWayBillNumber = '',
      items = [],
      notes = '',
    } = req.body || {};

    let resolvedName = String(recipientName || '').trim();
    let resolvedGstin = String(recipientGstin || '').trim().toUpperCase();
    if (clientId) {
      if (!mongoose.isValidObjectId(clientId)) return res.status(400).json({ success: false, message: 'Invalid client id.' });
      const cScope = await applyTenantScope({ _id: clientId }, req.user, 'client');
      const client = await Client.findOne(cScope).select('name gstin').lean();
      if (!client) return res.status(404).json({ success: false, message: 'Client not found.' });
      resolvedName = resolvedName || client.name;
      resolvedGstin = resolvedGstin || client.gstin || '';
    }
    if (!resolvedName) return res.status(400).json({ success: false, message: 'Recipient or client name is required.' });

    const { items: cleanItems, totalValue } = computeChallanTotals(items);
    if (!cleanItems.length) return res.status(400).json({ success: false, message: 'Add at least one dispatch item.' });

    const companyId = await getTenantCompanyId(req.user);
    const uniqueSuffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const challanNumber = `DC-${new Date().getFullYear()}-${uniqueSuffix}`;
    const doc = await DeliveryChallan.create({
      company: companyId || null,
      challanNumber,
      client: clientId || null,
      recipientName: resolvedName,
      recipientGstin: resolvedGstin,
      deliveryAddress: String(deliveryAddress).trim(),
      transporterName: String(transporterName).trim(),
      vehicleNumber: String(vehicleNumber).trim().toUpperCase(),
      lrNumber: String(lrNumber).trim(),
      eWayBillNumber: String(eWayBillNumber).trim(),
      items: cleanItems,
      totalValue,
      notes: String(notes).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Delivery Challan ${challanNumber} created!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.updateStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const nextStatus = req.body?.status;
    if (!['packed', 'dispatched', 'in_transit', 'delivered', 'cancelled'].includes(nextStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid status.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updated = await DeliveryChallan.findOneAndUpdate(scoped, { $set: { status: nextStatus } }, { new: true });
    if (!updated) return res.status(404).json({ success: false, message: 'Challan not found.' });
    res.json({ success: true, message: `Challan marked as ${nextStatus.replace('_', ' ')}.`, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.convertToInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const challan = await DeliveryChallan.findOne(scoped);
    if (!challan) return res.status(404).json({ success: false, message: 'Challan not found.' });
    if (challan.convertedInvoice) return res.status(409).json({ success: false, message: 'Invoice already created for this challan.' });
    if (!challan.client) return res.status(400).json({ success: false, message: 'Link a Client to convert this challan to an Invoice.' });

    const taxRate = Math.max(0, Math.min(50, Number(req.body?.taxRate ?? 18)));
    const subtotal = challan.totalValue;
    const tax = Math.round(((subtotal * taxRate) / 100) * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;
    const invSuffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const invoiceNumber = `INV-DC-${new Date().getFullYear()}-${invSuffix}`;

    const invoice = await Invoice.create({
      company: challan.company || null,
      invoiceNumber,
      client: challan.client,
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 15 * 86400000),
      status: 'pending',
      billedTo: { name: challan.recipientName, gstin: challan.recipientGstin || '', address: challan.deliveryAddress || '' },
      items: challan.items.map((it) => ({ name: it.name, hsnSac: it.hsnSac, quantity: it.quantity, unit: it.unit, rate: it.rate, taxRate, amount: it.amount })),
      subtotal,
      tax,
      taxRate,
      total,
      balanceDue: total,
      createdBy: req.user._id,
    });

    challan.convertedInvoice = invoice._id;
    await challan.save();
    res.status(201).json({ success: true, message: `GST Invoice ${invoiceNumber} created from ${challan.challanNumber}!`, data: { invoice, challan } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteChallan = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await DeliveryChallan.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Challan not found.' });
    res.json({ success: true, message: 'Delivery Challan removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
