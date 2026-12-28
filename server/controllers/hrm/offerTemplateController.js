const mongoose = require('mongoose');
const OfferTemplate = require('../../models/OfferTemplate');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

exports.getTemplates = async (req, res) => {
  try {
    const query = await applyTenantScope({ isActive: true }, req.user, 'default');
    res.json({ success: true, data: await OfferTemplate.find(query).sort({ name: 1 }) });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getTemplate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid template id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await OfferTemplate.findOne(query);
    if (!doc) return res.status(404).json({ success: false, message: 'Offer template not found' });
    res.json({ success: true, data: doc });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.createTemplate = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const body = { ...req.body };
    delete body.company;
    delete body.createdBy;
    res.status(201).json({ success: true, data: await OfferTemplate.create({ ...body, company: companyId || null, createdBy: req.user._id }) });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateTemplate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid template id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = { ...req.body };
    delete updates.company;
    delete updates.createdBy;
    const doc = await OfferTemplate.findOneAndUpdate(query, updates, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Offer template not found' });
    res.json({ success: true, data: doc });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteTemplate = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid template id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await OfferTemplate.findOneAndUpdate(query, { isActive: false }, { new: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Offer template not found' });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};

exports.getDefaultTemplate = async (req, res) => {
  try {
    const query = await applyTenantScope({ isDefault: true, isActive: true }, req.user, 'default');
    res.json({ success: true, data: await OfferTemplate.findOne(query) });
  } catch (e) { res.status(500).json({ success: false, message: e.message }); }
};