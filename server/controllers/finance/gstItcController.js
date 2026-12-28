const mongoose = require('mongoose');
const Invoice = require('../../models/Invoice');
const VendorBill = require('../../models/VendorBill');
const PettyCashEntry = require('../../models/PettyCashEntry');
const Company = require('../../models/Company');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const computeGst3bSummary = (invoices = [], vendorBills = []) => {
  const outputTaxable = invoices.reduce((s, i) => s + Number(i.subtotal || 0), 0);
  const outputCgst = invoices.reduce((s, i) => s + Number(i.gstDetails?.cgstAmount || 0), 0);
  const outputSgst = invoices.reduce((s, i) => s + Number(i.gstDetails?.sgstAmount || 0), 0);
  const outputIgst = invoices.reduce((s, i) => s + Number(i.gstDetails?.igstAmount || 0), 0);
  const explicitOutput = outputCgst + outputSgst + outputIgst;
  const fallbackOutput = invoices.reduce((s, i) => s + Number(i.tax || 0), 0);
  const totalOutputGst = Math.round((explicitOutput || fallbackOutput) * 100) / 100;

  const itcBase = vendorBills.reduce((s, b) => s + Number(b.baseAmount || 0), 0);
  const totalItc = Math.round(vendorBills.reduce((s, b) => s + Number(b.gstAmount || 0), 0) * 100) / 100;
  const totalTds = Math.round(vendorBills.reduce((s, b) => s + Number(b.tdsAmount || 0), 0) * 100) / 100;

  const netPayable = Math.round(Math.max(0, totalOutputGst - totalItc) * 100) / 100;
  const excessItcCredit = Math.round(Math.max(0, totalItc - totalOutputGst) * 100) / 100;

  return {
    salesCount: invoices.length,
    purchaseCount: vendorBills.length,
    outputTaxable: Math.round(outputTaxable * 100) / 100,
    outputCgst: Math.round(outputCgst * 100) / 100,
    outputSgst: Math.round(outputSgst * 100) / 100,
    outputIgst: Math.round(outputIgst * 100) / 100,
    totalOutputGst,
    itcBase: Math.round(itcBase * 100) / 100,
    totalItc,
    totalTds,
    netPayable,
    excessItcCredit,
  };
};

exports.computeGst3bSummary = computeGst3bSummary;

exports.getOverview = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const invScope = await applyTenantScope({ status: { $ne: 'cancelled' } }, req.user, 'default');
    const billScope = await applyTenantScope({}, req.user, 'default');
    const { month } = req.query; // optional YYYY-MM
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split('-').map(Number);
      const start = new Date(Date.UTC(y, m - 1, 1));
      const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      invScope.issueDate = { $gte: start, $lte: end };
      billScope.billDate = { $gte: start, $lte: end };
    }

    const [invoices, vendorBills, company] = await Promise.all([
      Invoice.find(invScope)
        .populate('client', 'name company gstin stateCode')
        .select('invoiceNumber issueDate subtotal tax total status billedTo gstDetails client')
        .sort({ issueDate: -1 })
        .limit(200)
        .lean(),
      VendorBill.find(billScope)
        .select('billNumber vendorName billDate baseAmount gstAmount tdsSection tdsRate tdsAmount netPayable status')
        .sort({ billDate: -1 })
        .limit(200)
        .lean(),
      companyId ? Company.findById(companyId).select('name gstin stateCode address').lean() : null,
    ]);

    const summary = computeGst3bSummary(invoices, vendorBills);
    res.json({
      success: true,
      data: {
        summary,
        company: { name: company?.name || '', gstin: company?.gstin || '', stateCode: company?.stateCode || '' },
        invoices,
        vendorBills,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateInvoiceEInvoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice id.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const inv = await Invoice.findOne(scoped);
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });

    const { irnNo, ackNo, ackDate, ewayBillNo, transport, vehicleNo } = req.body || {};
    inv.gstDetails = inv.gstDetails || {};
    if (irnNo !== undefined) inv.gstDetails.irnNo = String(irnNo).trim().slice(0, 120);
    if (ackNo !== undefined) inv.gstDetails.ackNo = String(ackNo).trim().slice(0, 80);
    if (ackDate !== undefined) inv.gstDetails.ackDate = String(ackDate).trim().slice(0, 40);
    if (ewayBillNo !== undefined) inv.gstDetails.ewayBillNo = String(ewayBillNo).trim().slice(0, 60);
    if (transport !== undefined) inv.gstDetails.transport = String(transport).trim().slice(0, 120);
    if (vehicleNo !== undefined) inv.gstDetails.vehicleNo = String(vehicleNo).trim().toUpperCase().slice(0, 30);
    await inv.save();

    res.json({ success: true, message: `Updated e-Invoice / e-Way details for ${inv.invoiceNumber}.`, data: inv });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.downloadGstr3bJson = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const invScope = await applyTenantScope({ status: { $ne: 'cancelled' } }, req.user, 'default');
    const billScope = await applyTenantScope({}, req.user, 'default');
    const [invoices, vendorBills, company] = await Promise.all([
      Invoice.find(invScope).select('subtotal tax gstDetails').lean(),
      VendorBill.find(billScope).select('baseAmount gstAmount tdsAmount').lean(),
      companyId ? Company.findById(companyId).select('gstin name').lean() : null,
    ]);
    const summary = computeGst3bSummary(invoices, vendorBills);
    const now = new Date();
    const payload = {
      gstin: company?.gstin || '',
      ret_period: `${String(now.getMonth() + 1).padStart(2, '0')}${now.getFullYear()}`,
      sup_details: {
        osup_det: {
          txval: summary.outputTaxable,
          iamt: summary.outputIgst,
          camt: summary.outputCgst,
          samt: summary.outputSgst,
          csamt: 0,
        },
      },
      itc_elg: {
        itc_avl: [{ ty: 'OTH', iamt: 0, camt: Math.round((summary.totalItc / 2) * 100) / 100, samt: Math.round((summary.totalItc / 2) * 100) / 100, csamt: 0 }],
        itc_net: { totalItc: summary.totalItc },
      },
      net_payable: summary.netPayable,
      excess_itc_credit: summary.excessItcCredit,
      tds_deducted_total: summary.totalTds,
      generatedAt: now.toISOString(),
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="GSTR3B_${now.toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getEInvoicePayload = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid invoice id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const inv = await Invoice.findOne(scoped).populate('client', 'name company gstin address stateCode').lean();
    if (!inv) return res.status(404).json({ success: false, message: 'Invoice not found.' });
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId ? await Company.findById(companyId).select('name gstin stateCode address').lean() : null;

    const payload = {
      Version: '1.1',
      TranDtls: { TaxSch: 'GST', SupTyp: 'B2B', RegRev: 'N' },
      DocDtls: { Typ: 'INV', No: inv.invoiceNumber, Dt: new Date(inv.issueDate).toLocaleDateString('en-GB') },
      SellerDtls: {
        Gstin: company?.gstin || '',
        LglNm: company?.name || 'Supplier',
        Stcd: company?.stateCode || '27',
      },
      BuyerDtls: {
        Gstin: inv.billedTo?.gstin || inv.client?.gstin || 'URP',
        LglNm: inv.billedTo?.name || inv.client?.company || inv.client?.name || 'Buyer',
        Pos: inv.billedTo?.stateCode || inv.client?.stateCode || company?.stateCode || '27',
      },
      ItemList: (inv.items || []).map((it, idx) => ({
        SlNo: String(idx + 1),
        PrdDesc: it.name || 'Item',
        HsnCd: it.hsnSac || '998314',
        Qty: Number(it.quantity || 1),
        Unit: it.unit || 'NOS',
        UnitPrice: Number(it.rate || 0),
        TotAmt: Number(it.amount || 0),
        AssAmt: Number(it.amount || 0),
        GstRt: Number(it.taxRate || inv.taxRate || 0),
      })),
      ValDtls: {
        AssVal: Number(inv.subtotal || 0),
        TotInvVal: Number(inv.total || 0),
      },
      EwbDtls: inv.gstDetails?.ewayBillNo
        ? { EwbNo: inv.gstDetails.ewayBillNo, VehNo: inv.gstDetails.vehicleNo || '', TransName: inv.gstDetails.transport || '' }
        : undefined,
    };
    res.json({ success: true, data: payload });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Petty Cash & Staff Imprest Register
exports.listPettyCash = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const entries = await PettyCashEntry.find(scope).sort({ entryDate: -1, createdAt: -1 }).limit(250).lean();
    const balance = entries.reduce((sum, e) => {
      if (e.entryType === 'replenish' || e.entryType === 'settlement') return sum + Number(e.amount || 0);
      return sum - Number(e.amount || 0);
    }, 0);
    const openAdvances = entries
      .filter((e) => e.entryType === 'advance' && e.status === 'open')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const totalExpenses = entries
      .filter((e) => e.entryType === 'expense')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    res.json({
      success: true,
      data: {
        entries,
        summary: {
          balance: Math.round(balance * 100) / 100,
          openAdvances: Math.round(openAdvances * 100) / 100,
          totalExpenses: Math.round(totalExpenses * 100) / 100,
          count: entries.length,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createPettyCash = async (req, res) => {
  try {
    const { entryType = 'expense', staffName, category = 'General', amount, entryDate, receiptRef = '', notes = '' } = req.body || {};
    if (!staffName || !String(staffName).trim() || !(Number(amount) > 0)) {
      return res.status(400).json({ success: false, message: 'Staff name and amount greater than 0 are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const entry = await PettyCashEntry.create({
      company: companyId || null,
      entryType: ['advance', 'expense', 'replenish', 'settlement'].includes(entryType) ? entryType : 'expense',
      staffName: String(staffName).trim(),
      category: String(category || 'General').trim(),
      amount: Number(amount),
      entryDate: entryDate ? new Date(entryDate) : new Date(),
      receiptRef: String(receiptRef || '').trim(),
      notes: String(notes || '').trim(),
      status: entryType === 'advance' ? 'open' : 'settled',
      settledAt: entryType === 'advance' ? null : new Date(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Petty cash entry recorded!', data: entry });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.settlePettyCash = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await PettyCashEntry.findOneAndUpdate(
      scoped,
      { $set: { status: 'settled', settledAt: new Date() } },
      { new: true }
    );
    if (!doc) return res.status(404).json({ success: false, message: 'Entry not found.' });
    res.json({ success: true, message: 'Advance marked settled!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deletePettyCash = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await PettyCashEntry.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Entry not found.' });
    res.json({ success: true, message: 'Entry removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
