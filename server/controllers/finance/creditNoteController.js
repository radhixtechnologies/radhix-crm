const mongoose = require('mongoose');
const CreditNote = require('../../models/CreditNote');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

exports.listCreditNotes = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    const items = await CreditNote.find(query).sort({ createdAt: -1 }).limit(200).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createCreditNote = async (req, res) => {
  try {
    const { noteType = 'credit', client, clientName, originalInvoiceNumber, reason, amount, gstRate = 18 } = req.body || {};
    if (!clientName || !reason || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Client name, reason, and positive amount are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const count = await CreditNote.countDocuments(companyId ? { company: companyId } : {});
    const prefix = noteType === 'debit' ? 'DN' : 'CN';
    const noteNumber = `${prefix}-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;
    const base = Math.round(Number(amount) * 100) / 100;
    const rate = Math.max(0, Number(gstRate) || 0);
    const gstAmount = Math.round(((base * rate) / 100) * 100) / 100;

    const created = await CreditNote.create({
      company: companyId || null,
      noteNumber,
      noteType: noteType === 'debit' ? 'debit' : 'credit',
      client: client && mongoose.isValidObjectId(client) ? client : null,
      clientName: String(clientName).trim(),
      originalInvoiceNumber: String(originalInvoiceNumber || '').trim(),
      reason: String(reason).trim(),
      amount: base,
      gstRate: rate,
      gstAmount,
      total: Math.round((base + gstAmount) * 100) / 100,
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `${noteNumber} issued!`, data: created });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteCreditNote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await CreditNote.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Note not found' });
    res.json({ success: true, message: `${deleted.noteNumber} deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
