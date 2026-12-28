const mongoose = require('mongoose');
const Deal = require('../../models/Deal');
const Client = require('../../models/Client');
const Employee = require('../../models/Employee');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });
const roleSlug = (user) => typeof user?.role === 'object' ? user.role?.slug : user?.role;
const canManageSalesTeam = (user) => roleSlug(user) === 'super_admin';

const dealAccessQuery = async (req, id) => {
  const query = { _id: id, isDeleted: { $ne: true } };
  if (!canManageSalesTeam(req.user)) {
    query.$or = [{ assignedTo: req.user._id }, { createdBy: req.user._id }];
  }
  return applyTenantScope(query, req.user, 'deal');
};

const buildQuery = async (req) => {
  const { page = 1, limit = 50, search, stage, owner, sortBy } = req.query;
  let query = { isDeleted: { $ne: true } };
  if (search) {
    const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (safeSearch) {
      query.$or = [
        { title: { $regex: safeSearch, $options: 'i' } },
        { name: { $regex: safeSearch, $options: 'i' } },
        { company: { $regex: safeSearch, $options: 'i' } },
        { contactName: { $regex: safeSearch, $options: 'i' } },
        { email: { $regex: safeSearch, $options: 'i' } },
        { phone: { $regex: safeSearch, $options: 'i' } },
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
  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    'value-high': { value: -1, createdAt: -1 },
    'value-low': { value: 1, createdAt: -1 },
  };
  return {
    query,
    sortSpec: sortMap[sortBy] || { createdAt: -1 },
    page: Math.max(1, Number(page) || 1),
    limit: Math.min(500, Math.max(1, Number(limit) || 50)),
  };
};

const ensureClientForWonDeal = async (deal, user) => {
  if (!deal) return null;
  if (deal.client) {
    const updated = await Client.findByIdAndUpdate(
      deal.client,
      { $set: { status: 'active', updatedAt: new Date() }, $addToSet: { linkedDeals: deal._id } },
      { new: true }
    );
    return updated;
  }

  const emp = deal.assignedTo
    ? await Employee.findOne({ user: deal.assignedTo, deletedAt: null }).select('_id').lean()
    : null;
  const createdClient = await Client.create({
    tenantCompany: deal.tenantCompany || (await getTenantCompanyId(user)) || null,
    name: deal.contactName || deal.name || deal.title || 'Client',
    email: deal.email || '',
    phone: deal.phone || '',
    company: deal.company || '',
    status: 'active',
    assignedTo: emp?._id || null,
    createdBy: user?._id || deal.createdBy || null,
    linkedDeals: [deal._id],
    notes: [{ content: `Auto-created when Deal "${deal.title}" was marked Closed-Won.`, addedBy: user?._id || null, addedAt: new Date() }],
  });
  deal.client = createdClient._id;
  await deal.save();
  return createdClient;
};

exports.getDeals = async (req, res) => {
  try {
    const { query, sortSpec, page, limit } = await buildQuery(req);
    const [data, total, summaryAgg] = await Promise.all([
      Deal.find(query).sort(sortSpec).skip((page - 1) * limit).limit(limit)
        .populate('client', 'name company status')
        .populate('contact', 'firstName lastName email')
        .populate('leadId', 'name status source')
        .populate('assignedTo', 'name email').lean(),
      Deal.countDocuments(query),
      Deal.aggregate([
        { $match: query },
        {
          $group: {
            _id: null,
            totalDeals: { $sum: 1 },
            totalValue: { $sum: { $ifNull: ['$value', 0] } },
            openCount: { $sum: { $cond: [{ $in: ['$stage', ['closed-won', 'closed-lost']] }, 0, 1] } },
            openValue: { $sum: { $cond: [{ $in: ['$stage', ['closed-won', 'closed-lost']] }, 0, { $ifNull: ['$value', 0] }] } },
            wonCount: { $sum: { $cond: [{ $eq: ['$stage', 'closed-won'] }, 1, 0] } },
            wonValue: { $sum: { $cond: [{ $eq: ['$stage', 'closed-won'] }, { $ifNull: ['$value', 0] }, 0] } },
            lostCount: { $sum: { $cond: [{ $eq: ['$stage', 'closed-lost'] }, 1, 0] } },
          },
        },
      ]),
    ]);
    const summary = summaryAgg[0] || {
      totalDeals: 0,
      totalValue: 0,
      openCount: 0,
      openValue: 0,
      wonCount: 0,
      wonValue: 0,
      lostCount: 0,
    };
    res.json({ success: true, data, total, page, pages: Math.ceil(total / limit), summary });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getDeal = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const data = await Deal.findOne(await dealAccessQuery(req, req.params.id))
      .populate('client')
      .populate('contact')
      .populate('leadId', 'name status source email phone')
      .populate('assignedTo', 'name email');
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
    if (data.client) {
      await Client.findByIdAndUpdate(data.client, { $addToSet: { linkedDeals: data._id }, updatedAt: new Date() });
    }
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
    }).populate('client').populate('contact').populate('leadId', 'name status source').populate('assignedTo', 'name email');
    if (!data) return res.status(404).json({ success: false, message: 'Deal not found' });
    if (data.client?._id) {
      await Client.findByIdAndUpdate(data.client._id, { $addToSet: { linkedDeals: data._id }, updatedAt: new Date() });
    }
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
    const data = await Deal.findOneAndUpdate(query, { isDeleted: true }, { new: true });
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

    let promotedClient = null;
    if (stage === 'closed-won') {
      promotedClient = await ensureClientForWonDeal(data, req.user);
      const { dispatchOutboundEvent } = require('../../utils/outboundDispatcher');
      if (data.tenantCompany) {
        dispatchOutboundEvent(data.tenantCompany, 'deal.won', {
          dealId: data._id,
          title: data.title,
          value: Number(data.value || 0),
        }).catch(() => {});
      }
      const { dispatchConversionEvent } = require('../../utils/conversionApi');
      dispatchConversionEvent({
        eventName: 'Purchase',
        eventId: `deal_${data._id}`,
        email: promotedClient?.email || '',
        phone: promotedClient?.phone || '',
        value: Number(data.value || 0),
      }).catch(() => {});
    }

    const hydrated = await Deal.findById(data._id)
      .populate('client')
      .populate('contact')
      .populate('leadId', 'name status source')
      .populate('assignedTo', 'name email');
    res.json({
      success: true,
      data: hydrated,
      client: promotedClient,
      message: stage === 'closed-won' && promotedClient
        ? `Deal won! Client "${promotedClient.name}" is now active.`
        : 'Deal stage updated',
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.convertDealToClient = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid deal ID' });
    const deal = await Deal.findOne(await dealAccessQuery(req, req.params.id));
    if (!deal) return res.status(404).json({ success: false, message: 'Deal not found' });
    const alreadyHadClient = Boolean(deal.client);
    const client = await ensureClientForWonDeal(deal, req.user);
    const hydrated = await Deal.findById(deal._id)
      .populate('client')
      .populate('contact')
      .populate('leadId', 'name status source')
      .populate('assignedTo', 'name email');
    res.status(alreadyHadClient ? 200 : 201).json({
      success: true,
      alreadyLinked: alreadyHadClient,
      message: alreadyHadClient
        ? `Deal linked client "${client.name}" promoted to Active.`
        : `Client "${client.name}" created and linked to this deal.`,
      data: { deal: hydrated, client },
    });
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
