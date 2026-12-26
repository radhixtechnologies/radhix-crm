const mongoose = require('mongoose');
const CustomFieldDefinition = require('../models/CustomFieldDefinition');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const toFieldKey = (label) =>
  String(label || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

exports.toFieldKey = toFieldKey;

exports.listFields = async (req, res) => {
  try {
    const query = await applyTenantScope({}, req.user, 'default');
    if (req.query.entityType && ['lead', 'deal', 'client', 'ticket'].includes(req.query.entityType)) {
      query.entityType = req.query.entityType;
    }
    const fields = await CustomFieldDefinition.find(query).sort({ entityType: 1, createdAt: 1 }).lean();
    res.json({ success: true, data: fields });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createField = async (req, res) => {
  try {
    const { entityType = 'lead', label, fieldType = 'text', options = [], placeholder = '', required = false } = req.body || {};
    if (!['lead', 'deal', 'client', 'ticket'].includes(entityType)) {
      return res.status(400).json({ success: false, message: 'Invalid entity type.' });
    }
    if (!label || !String(label).trim()) {
      return res.status(400).json({ success: false, message: 'Field label is required.' });
    }
    const key = toFieldKey(req.body.key || label);
    if (!key) return res.status(400).json({ success: false, message: 'Valid field label is required.' });

    const companyId = await getTenantCompanyId(req.user);
    const cleanOptions = Array.isArray(options)
      ? options.map((o) => String(o).trim()).filter(Boolean)
      : String(options || '').split(',').map((o) => o.trim()).filter(Boolean);

    if (fieldType === 'select' && cleanOptions.length === 0) {
      return res.status(400).json({ success: false, message: 'Dropdown field requires at least one option.' });
    }

    const doc = await CustomFieldDefinition.create({
      company: companyId || null,
      entityType,
      key,
      label: String(label).trim(),
      fieldType: ['text', 'number', 'date', 'select', 'checkbox'].includes(fieldType) ? fieldType : 'text',
      options: cleanOptions,
      placeholder: String(placeholder || '').trim(),
      required: Boolean(required),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Custom field "${doc.label}" added to ${entityType}!`, data: doc });
  } catch (error) {
    const msg = error?.code === 11000 ? 'A custom field with this key already exists for that module.' : error.message;
    res.status(400).json({ success: false, message: msg });
  }
};

exports.toggleField = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const field = await CustomFieldDefinition.findOne(scoped);
    if (!field) return res.status(404).json({ success: false, message: 'Field not found.' });
    field.isActive = !field.isActive;
    await field.save();
    res.json({ success: true, message: `Field ${field.isActive ? 'activated' : 'disabled'}.`, data: field });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteField = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await CustomFieldDefinition.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Field not found.' });
    res.json({ success: true, message: `Custom field "${deleted.label}" deleted.` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
