const mongoose = require('mongoose');
const PipelineStage = require('../models/PipelineStage');
const { getTenantCompanyId } = require('../utils/tenantHelper');

const sendError = (res, error) => {
  res.status(error.statusCode || 500).json({ success: false, message: error.message });
};

const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);

const getStageReadFilter = async (req) => {
  const role = getRoleSlug(req.user);
  const base = req.query.includeInactive === 'true' ? {} : { isActive: true };
  if (role === 'super_admin') return base;
  const companyId = await getTenantCompanyId(req.user);
  if (companyId) {
    return { ...base, $or: [{ company: companyId }, { company: null }] };
  }
  return { ...base, company: null };
};

const getStageWriteFilter = async (req, id) => {
  const role = getRoleSlug(req.user);
  if (role === 'super_admin') return { _id: id };
  const companyId = await getTenantCompanyId(req.user);
  if (!companyId) return { _id: id, company: new mongoose.Types.ObjectId() };
  return { _id: id, company: companyId };
};

const getStages = async (req, res) => {
  try {
    const query = await getStageReadFilter(req);
    const stages = await PipelineStage.find(query).sort({ order: 1, createdAt: 1 });
    res.json({ success: true, data: stages });
  } catch (error) {
    sendError(res, error);
  }
};

const createStage = async (req, res) => {
  try {
    const { name, key, description, color, order, isActive } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Stage name is required' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const normalizedKey = String(key || name).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const stage = await PipelineStage.create({
      company: companyId || null,
      name: String(name).trim(),
      key: normalizedKey,
      ...(description !== undefined ? { description } : {}),
      ...(color !== undefined ? { color } : {}),
      ...(order !== undefined ? { order } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
    });
    res.status(201).json({ success: true, data: stage });
  } catch (error) {
    sendError(res, error);
  }
};

const updateStage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid pipeline stage id' });
    }
    const updates = {};
    ['name', 'key', 'description', 'color', 'order', 'isActive'].forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = req.body[field];
      }
    });
    const filter = await getStageWriteFilter(req, req.params.id);
    const stage = await PipelineStage.findOneAndUpdate(filter, updates, {
      new: true,
      runValidators: true,
    });
    if (!stage) return res.status(404).json({ success: false, message: 'Pipeline stage not found' });
    res.json({ success: true, data: stage });
  } catch (error) {
    sendError(res, error);
  }
};

const deleteStage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid pipeline stage id' });
    }
    const filter = await getStageWriteFilter(req, req.params.id);
    const stage = await PipelineStage.findOneAndUpdate(filter, { isActive: false }, { new: true });
    if (!stage) return res.status(404).json({ success: false, message: 'Pipeline stage not found' });
    res.json({ success: true, data: stage });
  } catch (error) {
    sendError(res, error);
  }
};

const reorderStages = async (req, res) => {
  try {
    const stages = Array.isArray(req.body?.stages) ? req.body.stages : [];
    const role = getRoleSlug(req.user);
    const companyId = role === 'super_admin' ? null : await getTenantCompanyId(req.user);
    await Promise.all(
      stages
        .filter((stage) => mongoose.isValidObjectId(stage?._id || stage?.id))
        .map((stage, index) => {
          const id = stage._id || stage.id;
          const filter = role === 'super_admin' ? { _id: id } : { _id: id, company: companyId || new mongoose.Types.ObjectId() };
          return PipelineStage.findOneAndUpdate(filter, { order: index });
        })
    );
    const readQuery = await getStageReadFilter({ ...req, query: { includeInactive: 'false' } });
    const updatedStages = await PipelineStage.find(readQuery).sort({ order: 1 });
    res.json({ success: true, data: updatedStages });
  } catch (error) {
    sendError(res, error);
  }
};

module.exports = { getStages, createStage, updateStage, deleteStage, reorderStages };