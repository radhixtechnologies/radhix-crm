const mongoose = require('mongoose');
const Tax = require('../../models/Tax');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const fail = (res, e) => res.status(500).json({ success: false, message: e.message });

exports.getTaxes = async (req, res) => {
  try {
    const query = await applyTenantScope({ isActive: true }, req.user, 'default');
    res.json({ success: true, data: await Tax.find(query).sort({ name: 1 }) });
  } catch (e) { fail(res, e); }
};

exports.getTax = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid tax id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await Tax.findOne(query);
    if (!doc) return res.status(404).json({ success: false, message: 'Tax not found' });
    res.json({ success: true, data: doc });
  } catch (e) { fail(res, e); }
};

exports.createTax = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const body = { ...req.body };
    delete body.company;
    delete body.createdBy;
    const doc = await Tax.create({ ...body, company: companyId || null, createdBy: req.user._id });
    res.status(201).json({ success: true, data: doc });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.updateTax = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid tax id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const updates = { ...req.body };
    delete updates.company;
    delete updates.createdBy;
    const doc = await Tax.findOneAndUpdate(query, updates, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Tax not found' });
    res.json({ success: true, data: doc });
  } catch (e) { res.status(400).json({ success: false, message: e.message }); }
};

exports.deleteTax = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid tax id' });
    const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await Tax.findOneAndUpdate(query, { isActive: false }, { new: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Tax not found' });
    res.json({ success: true, data: doc });
  } catch (e) { fail(res, e); }
};