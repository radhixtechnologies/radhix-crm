const crypto = require('crypto');
const mongoose = require('mongoose');
const Timesheet = require('../../models/Timesheet');
const Employee = require('../../models/Employee');
const Client = require('../../models/Client');
const Invoice = require('../../models/Invoice');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');
const { getRoleSlug } = require('../../middlewares/auth');

const computeBillableTotals = (hoursList = [], hourlyRate = 0, taxRate = 18) => {
  const totalHours = Math.round(hoursList.reduce((s, h) => s + Math.max(0, Number(h) || 0), 0) * 100) / 100;
  const rate = Math.max(0, Number(hourlyRate) || 0);
  const taxPct = Math.max(0, Math.min(50, Number(taxRate) || 0));
  const subtotal = Math.round(totalHours * rate * 100) / 100;
  const tax = Math.round(((subtotal * taxPct) / 100) * 100) / 100;
  const total = Math.round((subtotal + tax) * 100) / 100;
  return { totalHours, hourlyRate: rate, taxRate: taxPct, subtotal, tax, total };
};

exports.computeBillableTotals = computeBillableTotals;

exports.getOverview = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const empScope = await applyTenantScope({ deletedAt: null }, req.user, 'employee');
    const clientScope = getRoleSlug(req.user) === 'accountant' && companyId
      ? { tenantCompany: companyId }
      : await applyTenantScope({}, req.user, 'client');
    const [employees, clients] = await Promise.all([
      Employee.find(empScope).select('_id employeeId user').populate('user', 'name').lean(),
      Client.find(clientScope).select('name gstin email').sort({ name: 1 }).limit(150).lean(),
    ]);
    const empIds = employees.map((e) => e._id);
    const timesheets = empIds.length
      ? await Timesheet.find({ employee: { $in: empIds }, isBilled: { $ne: true } })
          .populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name' } })
          .sort({ date: -1 })
          .limit(150)
          .lean()
      : [];

    res.json({ success: true, data: { timesheets, clients } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.convertHoursToInvoice = async (req, res) => {
  try {
    const { clientId, timesheetIds = [], hourlyRate = 0, taxRate = 18, description = 'Billable Consulting & Delivery Hours' } = req.body || {};
    if (!mongoose.isValidObjectId(clientId)) return res.status(400).json({ success: false, message: 'Select a valid client.' });
    if (!Array.isArray(timesheetIds) || timesheetIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Select at least one timesheet entry.' });
    }
    const validIds = timesheetIds.filter((id) => mongoose.isValidObjectId(id));
    if (!validIds.length) return res.status(400).json({ success: false, message: 'No valid timesheet entries selected.' });

    const companyId = await getTenantCompanyId(req.user);
    const empScope = await applyTenantScope({ deletedAt: null }, req.user, 'employee');
    const clientScope = getRoleSlug(req.user) === 'accountant' && companyId
      ? { _id: clientId, tenantCompany: companyId }
      : await applyTenantScope({ _id: clientId }, req.user, 'client');
    const [employees, client] = await Promise.all([
      Employee.find(empScope).select('_id').lean(),
      Client.findOne(clientScope).select('name gstin').lean(),
    ]);
    if (!client) return res.status(404).json({ success: false, message: 'Client not found.' });

    const empIds = employees.map((e) => e._id);
    const entries = await Timesheet.find({ _id: { $in: validIds }, employee: { $in: empIds }, isBilled: { $ne: true } }).lean();
    if (!entries.length) return res.status(404).json({ success: false, message: 'No unbilled timesheet records found for your workspace.' });

    const calcs = computeBillableTotals(entries.map((e) => e.hours), hourlyRate, taxRate);
    if (calcs.subtotal <= 0) return res.status(400).json({ success: false, message: 'Hourly rate and total hours must be greater than zero.' });

    const uniqueSuffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const invoiceNumber = `INV-HR-${new Date().getFullYear()}-${uniqueSuffix}`;
    const invoice = await Invoice.create({
      company: companyId || null,
      invoiceNumber,
      client: client._id,
      issueDate: new Date(),
      dueDate: new Date(Date.now() + 15 * 86400000),
      status: 'pending',
      billedTo: { name: client.name, gstin: client.gstin || '' },
      items: [{
        name: String(description).trim(),
        description: `${entries.length} timesheet entry(s), ${calcs.totalHours} hrs @ ₹${calcs.hourlyRate}/hr`,
        hsnSac: '998314',
        quantity: calcs.totalHours,
        unit: 'HRS',
        rate: calcs.hourlyRate,
        taxRate: calcs.taxRate,
        amount: calcs.subtotal,
      }],
      subtotal: calcs.subtotal,
      tax: calcs.tax,
      taxRate: calcs.taxRate,
      total: calcs.total,
      balanceDue: calcs.total,
      createdBy: req.user._id,
    });

    await Timesheet.updateMany(
      { _id: { $in: entries.map((e) => e._id) } },
      { $set: { isBilled: true, billedInvoice: invoice._id, isEditable: false } }
    );

    res.status(201).json({
      success: true,
      message: `Invoice ${invoiceNumber} created for ${calcs.totalHours} hrs (₹${calcs.total.toLocaleString('en-IN')})!`,
      data: invoice,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
