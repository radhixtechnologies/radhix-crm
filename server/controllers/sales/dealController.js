const mongoose = require('mongoose');
const Deal = require('../../models/Deal');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });
const roleSlug = (user) => typeof user?.role === 'object' ? user.role?.slug : user?.role;
const canManageSalesTeam = (user) => {
  const role = roleSlug(user) || '';
  return role === 'super_admin' || role === 'admin' || role.endsWith('_admin') || role.endsWith('_manager');
};

const dealAccessQuery = async (req, id) => {
  let query = { _id: id, isDeleted: { $ne: true } };
  if (!canManageSalesTeam(req.user)) {
    query.$or = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
  }
  return applyTenantScope(query, req.user, 'deal');
};

const buildQuery = async (req) => {
  const { page = 1, limit = 50, search, stage, owner } = req.query;
  let query = { isDeleted: { $ne: true } };
  if (search) {
    const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (safeSearch) {
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { name: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
      ];
    }
  }
  if (stage) query.stage = stage;
  if (!canManageSalesTeam(req.user)) {
    const ownerOr = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
    if (query.$or) {
      query.$and = [{ $or: ownerOr }, { $or: query.$or }];
      delete query.$or;
    } else {
      query.$or = ownerOr;
    }
  } else if (owner && owner !== 'all') {
    if (owner === 'me') {
      const ownerOr = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
      if (query.$or) {
        query.$and = [...(query.$and || []), { $or: ownerOr }, { $or: query.$or }];
        delete query.$or;
      } else {
        query.$or = ownerOr;
      }
    } else if (owner === 'unassigned') {
      query.assignedTo = null;
    } else if (mongoose.isValidObjectId(owner)) {
      query.assignedTo = owner;
    } else {
      query._id = null;
    }
  }
  query = await applyTenantScope(query, req.user, 'deal');
  return {
    query,
    page: Math.max(1, Number(page) || 1),
    limit: Math.min(500, Math.max(1, Number(limit) || 50)),
  };
};

exports.getDeals = async (req, res) => {
  try {
    const { query, page, limit } = await buildQuery(req);
    const [data, total] = await Promise.all([
      Deal.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate('client', 'name company').populate('contact', 'firstName lastName email')
        .populate('assignedTo', 'name email').lean(),
      Deal.countDocuments(query),
    ]);
    res.json({ success: true, data, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getDeal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const data = await Deal.findOne(await dealAccessQuery(req, req.params.id))
      .populate('client').populate('contact').populate('assignedTo', 'name email');
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createDeal = async (req, res) => {
  try {
    const body = req.body || {};
    const dealCompanyId = await getTenantCompanyId(req.user);
    const dealData = { ...body, createdBy: req.user._id, tenantCompany: dealCompanyId || null };
    if (!canManageSalesTeam(req.user)) dealData.assignedTo = req.user._id;
    const data = await Deal.create(dealData);
    res.status(201).json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateDeal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const updates = { ...(req.body || {}) };
    delete updates.tenantCompany;
    delete updates.createdBy;
    delete updates.isDeleted;
    if (!canManageSalesTeam(req.user)) delete updates.assignedTo;
    const data = await Deal.findOneAndUpdate(await dealAccessQuery(req, req.params.id), updates, {
      new: true,
      runValidators: true,
    }).populate('client').populate('contact').populate('assignedTo', 'name email');
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteDeal = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers can delete deals' });
  }
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const query = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal');
    const data = await Deal.findOneAndUpdate(
      query,
      { isDeleted: true },
      { new: true },
    );
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    res.json({ success: true, message: 'Deal deleted' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.changeStage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const stage = req.body?.stage;
    const derivedStatus = stage === 'closed-won' ? 'won' : stage === 'closed-lost' ? 'lost' : 'open';
    const data = await Deal.findOneAndUpdate(
      await dealAccessQuery(req, req.params.id),
      {
        stage,
        status: derivedStatus,
        ...(stage === 'closed-won' ? { wonDate: new Date() } : {}),
        ...(stage === 'closed-lost' ? { lostDate: new Date() } : {}),
      },
      { new: true, runValidators: true },
    );
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.addNote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const content = req.body?.content;
    const data = await Deal.findOneAndUpdate(
      await dealAccessQuery(req, req.params.id),
      { $push: { notes: { content, addedBy: req.user._id } } },
      { new: true },
    );
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};
