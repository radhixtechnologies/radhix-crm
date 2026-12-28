const mongoose = require('mongoose');
const RecurringInvoice = require('../../models/RecurringInvoice');
const Invoice = require('../../models/Invoice');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const advanceDate = (d, frequency) => {
  const next = new Date(d);
  if (frequency === 'yearly') next.setFullYear(next.getFullYear() + 1);
  else if (frequency === 'quarterly') next.setMonth(next.getMonth() + 3);
  else next.setMonth(next.getMonth() + 1);
  return next;
};

exports.listRecurring = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const items = await RecurringInvoice.find(query).sort({ nextRunDate: 1 }).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRecurring = async (req, res) => {
  try {
    const { title, client, clientName, clientEmail, frequency, amount, taxRate = 18, nextRunDate, notes } = req.body || {};
    if (!title || !clientName || Number(amount) <= 0 || !nextRunDate) {
      return res.status(400).json({ success: false, message: 'Title, client, positive amount, and start date are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const created = await RecurringInvoice.create({
      company: companyId || null,
      title: String(title).trim(),
      client: client && mongoose.isValidObjectId(client) ? client : null,
      clientName: String(clientName).trim(),
      clientEmail: String(clientEmail || '').trim(),
      frequency: ['monthly', 'quarterly', 'yearly'].includes(frequency) ? frequency : 'monthly',
      amount: Number(amount),
      taxRate: Number(taxRate) || 0,
      nextRunDate: new Date(nextRunDate),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Recurring profile "${created.title}" created!`, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.toggleRecurring = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await RecurringInvoice.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Recurring profile not found' });
    doc.status = doc.status === 'active' ? 'paused' : 'active';
    await doc.save();
    res.json({ success: true, message: `Recurring invoice ${doc.status}.`, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generateNow = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const rec = await RecurringInvoice.findOne(scoped);
    if (!rec) return res.status(404).json({ success: false, message: 'Recurring profile not found' });

    if (!rec.client) {
      return res.status(400).json({ success: false, message: 'Link a client to this recurring profile before generating an invoice.' });
    }
    const crypto = require('crypto');
    const uniqueSuffix = `${String(Date.now()).slice(-4)}${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const invoiceNumber = `REC-${new Date().getFullYear()}-${uniqueSuffix}`;
    const subtotal = Number(rec.amount) || 0;
    const tax = Math.round(((subtotal * (Number(rec.taxRate) || 0)) / 100) * 100) / 100;
    const total = Math.round((subtotal + tax) * 100) / 100;
    const dueDate = new Date(Date.now() + 7 * 86400000);

    const invoice = await Invoice.create({
      company: rec.company || null,
      invoiceNumber,
      client: rec.client,
      billedTo: { name: rec.clientName },
      issueDate: new Date(),
      dueDate,
      status: 'pending',
      items: [{ name: rec.title, description: `Recurring (${rec.frequency})`, quantity: 1, rate: subtotal, taxRate: rec.taxRate, amount: subtotal }],
      subtotal,
      tax,
      taxRate: rec.taxRate,
      total,
      balanceDue: total,
      notes: rec.notes || '',
      createdBy: req.user._id,
    });

    rec.lastGeneratedAt = new Date();
    rec.generatedCount = (rec.generatedCount || 0) + 1;
    rec.nextRunDate = advanceDate(rec.nextRunDate, rec.frequency);
    await rec.save();

    res.status(201).json({ success: true, message: `Invoice ${invoice.invoiceNumber} generated!`, data: { invoice, recurring: rec } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteRecurring = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await RecurringInvoice.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Recurring profile not found' });
    res.json({ success: true, message: 'Recurring profile deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.advanceDate = advanceDate;
