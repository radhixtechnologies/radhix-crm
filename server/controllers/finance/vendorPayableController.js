const mongoose = require('mongoose');
const Vendor = require('../../models/Vendor');
const VendorBill = require('../../models/VendorBill');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const calculateBillAmounts = ({ baseAmount = 0, gstAmount = 0, tdsRate = 0 }) => {
  const base = Math.max(0, Number(baseAmount) || 0);
  const gst = Math.max(0, Number(gstAmount) || 0);
  const rate = Math.max(0, Math.min(30, Number(tdsRate) || 0));
  const tdsAmount = Math.round(((base * rate) / 100) * 100) / 100;
  const netPayable = Math.round((base + gst - tdsAmount) * 100) / 100;
  return { baseAmount: base, gstAmount: gst, tdsRate: rate, tdsAmount, netPayable };
};

exports.calculateBillAmounts = calculateBillAmounts;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [vendors, bills] = await Promise.all([
      Vendor.find(scope).sort({ createdAt: -1 }).lean(),
      VendorBill.find(scope).populate('vendor', 'name gstin').sort({ dueDate: 1 }).lean(),
    ]);

    const now = Date.now();
    const summary = bills.reduce(
      (acc, b) => {
        const balance = Math.max(0, Number(b.netPayable || 0) - Number(b.paidAmount || 0));
        if (b.status !== 'paid') {
          acc.totalPayable += balance;
          if (b.dueDate && new Date(b.dueDate).getTime() < now) acc.overdueCount += 1;
        }
        acc.totalTds += Number(b.tdsAmount || 0);
        acc.totalGstItc += Number(b.gstAmount || 0);
        return acc;
      },
      { vendorCount: vendors.length, billCount: bills.length, totalPayable: 0, totalTds: 0, totalGstItc: 0, overdueCount: 0 }
    );

    res.json({ success: true, data: { summary, vendors, bills } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createVendor = async (req, res) => {
  try {
    const { name, gstin = '', pan = '', email = '', phone = '', category = 'Services', defaultTdsSection = '194C', defaultTdsRate = 2, bankAccount = '', ifsc = '' } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: 'Vendor name is required.' });
    const companyId = await getTenantCompanyId(req.user);
    const vendor = await Vendor.create({
      company: companyId || null,
      name: String(name).trim(),
      gstin: String(gstin).trim().toUpperCase(),
      pan: String(pan).trim().toUpperCase(),
      email: String(email).trim(),
      phone: String(phone).trim(),
      category: String(category || 'Services').trim(),
      defaultTdsSection: String(defaultTdsSection || '194C').trim(),
      defaultTdsRate: Math.max(0, Math.min(30, Number(defaultTdsRate) || 0)),
      bankAccount: String(bankAccount).trim(),
      ifsc: String(ifsc).trim().toUpperCase(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Vendor "${vendor.name}" added!`, data: vendor });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteVendor = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await Vendor.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Vendor not found.' });
    res.json({ success: true, message: 'Vendor removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createBill = async (req, res) => {
  try {
    const { vendorId = null, vendorName = '', billNumber, billDate, dueDate, baseAmount, gstAmount = 0, tdsSection = '194C', tdsRate = 0, notes = '' } = req.body || {};
    if (!billNumber || !dueDate || Number(baseAmount) <= 0) {
      return res.status(400).json({ success: false, message: 'Bill number, due date, and positive base amount are required.' });
    }
    let resolvedVendorName = String(vendorName || '').trim();
    if (vendorId) {
      if (!mongoose.isValidObjectId(vendorId)) return res.status(400).json({ success: false, message: 'Invalid vendor id.' });
      const vScoped = await applyTenantScope({ _id: vendorId }, req.user, 'default');
      const v = await Vendor.findOne(vScoped).select('name').lean();
      if (!v) return res.status(404).json({ success: false, message: 'Vendor not found.' });
      resolvedVendorName = v.name;
    }
    if (!resolvedVendorName) return res.status(400).json({ success: false, message: 'Select a vendor or enter vendor name.' });

    const calcs = calculateBillAmounts({ baseAmount, gstAmount, tdsRate });
    const companyId = await getTenantCompanyId(req.user);
    const bill = await VendorBill.create({
      company: companyId || null,
      vendor: vendorId || null,
      vendorName: resolvedVendorName,
      billNumber: String(billNumber).trim(),
      billDate: billDate ? new Date(billDate) : new Date(),
      dueDate: new Date(dueDate),
      tdsSection: String(tdsSection || '194C').trim(),
      ...calcs,
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Vendor bill ${bill.billNumber} recorded (TDS ₹${bill.tdsAmount.toLocaleString('en-IN')}).`, data: bill });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.recordBillPayment = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid bill id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const bill = await VendorBill.findOne(scoped);
    if (!bill) return res.status(404).json({ success: false, message: 'Bill not found.' });
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Enter a valid payment amount.' });
    }
    bill.paidAmount = Math.min(bill.netPayable, Math.round((Number(bill.paidAmount || 0) + amount) * 100) / 100);
    if (bill.paidAmount >= bill.netPayable - 0.01) {
      bill.status = 'paid';
      bill.paidAt = new Date();
    } else {
      bill.status = 'partial';
    }
    await bill.save();
    res.json({ success: true, message: `Payment recorded for ${bill.billNumber}.`, data: bill });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteBill = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await VendorBill.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Bill not found.' });
    res.json({ success: true, message: 'Vendor bill deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
