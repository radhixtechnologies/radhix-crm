const mongoose = require('mongoose');
const VaultDocument = require('../models/VaultDocument');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const getExpiryState = (expiryDate, reminderDaysBefore = 30, now = new Date()) => {
  const daysLeft = Math.ceil((new Date(expiryDate).getTime() - now.getTime()) / 86400000);
  if (daysLeft < 0) return { state: 'expired', daysLeft };
  if (daysLeft <= reminderDaysBefore) return { state: 'expiring_soon', daysLeft };
  return { state: 'valid', daysLeft };
};

exports.getExpiryState = getExpiryState;

exports.listDocuments = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const docs = await VaultDocument.find(scope).sort({ expiryDate: 1 }).lean();
    const now = new Date();
    const enriched = docs.map((d) => ({ ...d, ...getExpiryState(d.expiryDate, d.reminderDaysBefore || 30, now) }));
    res.json({
      success: true,
      data: {
        summary: {
          total: enriched.length,
          expired: enriched.filter((d) => d.state === 'expired').length,
          expiringSoon: enriched.filter((d) => d.state === 'expiring_soon').length,
          valid: enriched.filter((d) => d.state === 'valid').length,
        },
        documents: enriched,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createDocument = async (req, res) => {
  try {
    const { title, category = 'license', docNumber = '', issuer = '', expiryDate, reminderDaysBefore = 30, fileUrl = '', notes = '' } = req.body || {};
    if (!title || !expiryDate) {
      return res.status(400).json({ success: false, message: 'Document title and expiry date are required.' });
    }
    const safeUrl = fileUrl && /^https?:\/\//i.test(String(fileUrl).trim()) ? String(fileUrl).trim() : '';
    const companyId = await getTenantCompanyId(req.user);
    const doc = await VaultDocument.create({
      company: companyId || null,
      title: String(title).trim(),
      category: ['gst', 'msme', 'fssai', 'nda', 'agreement', 'license', 'insurance', 'other'].includes(category) ? category : 'license',
      docNumber: String(docNumber).trim(),
      issuer: String(issuer).trim(),
      expiryDate: new Date(expiryDate),
      reminderDaysBefore: Math.max(1, Math.min(180, Number(reminderDaysBefore) || 30)),
      fileUrl: safeUrl,
      notes: String(notes).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `"${doc.title}" saved to Document e-Vault!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDocument = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await VaultDocument.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Document not found.' });
    res.json({ success: true, message: 'Document removed from vault.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
