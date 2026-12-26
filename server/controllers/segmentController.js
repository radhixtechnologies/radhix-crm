const mongoose = require('mongoose');
const Segment = require('../models/Segment');
const Contact = require('../models/Contact');
const Lead = require('../models/Lead');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildDynamicRuleQuery = (rules) => {
  if (!rules) return {};
  if (!Array.isArray(rules)) {
    const legacy = {};
    if (rules.status) legacy.status = rules.status;
    if (rules.source) legacy.source = rules.source;
    if (rules.industry) legacy.industry = rules.industry;
    return legacy;
  }

  const andConditions = [];
  for (const rule of rules) {
    if (!rule || !rule.field || rule.value === undefined || rule.value === '') continue;
    const field = String(rule.field).trim();
    const op = String(rule.operator || 'equals');
    const raw = rule.value;

    if (field === 'location') {
      const rx = escapeRegex(String(raw).trim());
      andConditions.push({
        $or: [
          { 'address.city': { $regex: rx, $options: 'i' } },
          { 'address.country': { $regex: rx, $options: 'i' } },
        ],
      });
      continue;
    }

    if (op === 'equals') {
      andConditions.push({ [field]: raw });
    } else if (op === 'not_equals') {
      andConditions.push({ [field]: { $ne: raw } });
    } else if (op === 'contains') {
      andConditions.push({ [field]: { $regex: escapeRegex(raw), $options: 'i' } });
    } else if (op === 'not_contains') {
      andConditions.push({ [field]: { $not: new RegExp(escapeRegex(raw), 'i') } });
    } else if (op === 'in') {
      const list = Array.isArray(raw) ? raw : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
      if (list.length) andConditions.push({ [field]: { $in: list } });
    } else if (op === 'not_in') {
      const list = Array.isArray(raw) ? raw : String(raw).split(',').map((s) => s.trim()).filter(Boolean);
      if (list.length) andConditions.push({ [field]: { $nin: list } });
    } else if (op === 'greater_than') {
      const val = field === 'createdAt' ? new Date(raw) : Number(raw);
      if (!Number.isNaN(val instanceof Date ? val.getTime() : val)) andConditions.push({ [field]: { $gt: val } });
    } else if (op === 'less_than') {
      const val = field === 'createdAt' ? new Date(raw) : Number(raw);
      if (!Number.isNaN(val instanceof Date ? val.getTime() : val)) andConditions.push({ [field]: { $lt: val } });
    } else if (op === 'between') {
      const parts = String(raw).split(',').map((s) => s.trim());
      if (parts.length === 2 && parts[0] && parts[1]) {
        const min = field === 'createdAt' ? new Date(parts[0]) : Number(parts[0]);
        const max = field === 'createdAt' ? new Date(parts[1]) : Number(parts[1]);
        andConditions.push({ [field]: { $gte: min, $lte: max } });
      }
    }
  }
  return andConditions.length > 0 ? { $and: andConditions } : {};
};

const resolveSegment = async (id, user = null) => {
  const scopeFilter = user ? await applyTenantScope({ _id: id }, user, 'default') : { _id: id };
  const segment = await Segment.findOne(scopeFilter).lean();
  if (!segment) {
    const err = new Error('Segment not found');
    err.status = 404;
    throw err;
  }

  const fakeUser = user || (segment.company ? { role: 'admin', company: segment.company } : null);
  if (segment.type === 'static') {
    const contactIds = [...(segment.staticMembers?.contacts || []), ...(segment.members || [])];
    const leadIds = segment.staticMembers?.leads || [];
    const contactQuery = fakeUser
      ? await applyTenantScope({ _id: { $in: contactIds } }, fakeUser, 'contact')
      : { _id: { $in: contactIds } };
    const leadQuery = fakeUser
      ? await applyTenantScope({ _id: { $in: leadIds } }, fakeUser, 'lead')
      : { _id: { $in: leadIds } };
    const [contacts, leads] = await Promise.all([
      contactIds.length ? Contact.find(contactQuery).lean() : [],
      leadIds.length ? Lead.find(leadQuery).lean() : [],
    ]);
    return { contacts, leads, totalMembers: contacts.length + leads.length };
  }

  const ruleQuery = buildDynamicRuleQuery(segment.rules);
  const [contactQuery, leadQuery] = fakeUser
    ? await Promise.all([
        applyTenantScope(ruleQuery, fakeUser, 'contact'),
        applyTenantScope(ruleQuery, fakeUser, 'lead'),
      ])
    : [ruleQuery, ruleQuery];

  const [contacts, leads] = await Promise.all([
    Contact.find(contactQuery).lean(),
    Lead.find(leadQuery).lean(),
  ]);
  return { contacts, leads, totalMembers: contacts.length + leads.length };
};

const sanitizeSegmentPayload = (body) => {
  const payload = { ...body };
  if (!payload.owner || !mongoose.isValidObjectId(payload.owner)) {
    payload.owner = null;
  }
  if (!payload.staticMembers) {
    payload.staticMembers = { leads: [], contacts: [] };
  }
  return payload;
};

exports.resolveSegment = resolveSegment;

exports.getAllSegments = async (req, res) => {
  try {
    const query = {};
    if (req.query.search) {
      query.name = { $regex: escapeRegex(String(req.query.search).trim()), $options: 'i' };
    }
    if (req.query.type) query.type = req.query.type;
    const scopedQuery = await applyTenantScope(query, req.user, 'default');
    const segments = await Segment.find(scopedQuery)
      .populate({ path: 'owner', select: 'user employeeId', populate: { path: 'user', select: 'name' } })
      .sort({ createdAt: -1 });
    res.json({ success: true, data: { segments } });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

exports.getSegmentById = async (req, res) => {
  try {
    const scopedQuery = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const data = await Segment.findOne(scopedQuery)
      .populate({ path: 'owner', select: 'user employeeId', populate: { path: 'user', select: 'name' } });
    if (!data) return res.status(404).json({ success: false, message: 'Segment not found' });
    res.json({ success: true, data });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

exports.createSegment = async (req, res) => {
  try {
    const payload = sanitizeSegmentPayload(req.body);
    const companyId = await getTenantCompanyId(req.user);
    const created = await Segment.create({
      ...payload,
      company: companyId || null,
      createdBy: req.user._id,
    });
    const resolved = await resolveSegment(created._id, req.user);
    const counts = {
      total: resolved.totalMembers,
      totalMembers: resolved.totalMembers,
      contacts: resolved.contacts.length,
      leads: resolved.leads.length,
    };
    const updated = await Segment.findByIdAndUpdate(
      created._id,
      { cachedCounts: counts },
      { new: true }
    );
    res.status(201).json({ success: true, data: updated || created });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.updateSegment = async (req, res) => {
  try {
    const scopedQuery = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const payload = sanitizeSegmentPayload(req.body);
    delete payload.company;
    const data = await Segment.findOneAndUpdate(scopedQuery, payload, { new: true, runValidators: true });
    if (!data) return res.status(404).json({ success: false, message: 'Segment not found' });
    const resolved = await resolveSegment(data._id, req.user);
    const updated = await Segment.findByIdAndUpdate(
      data._id,
      { cachedCounts: { total: resolved.totalMembers, contacts: resolved.contacts.length, leads: resolved.leads.length } },
      { new: true }
    );
    res.json({ success: true, data: updated || data });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};

exports.deleteSegment = async (req, res) => {
  try {
    const scopedQuery = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await Segment.findOneAndDelete(scopedQuery);
    if (!deleted) return res.status(404).json({ success: false, message: 'Segment not found' });
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};

exports.resolveSegmentMembers = async (req, res) => {
  try {
    const data = await resolveSegment(req.params.id, req.user);
    res.json({ success: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
};

exports.refreshSegment = async (req, res) => {
  try {
    const resolved = await resolveSegment(req.params.id, req.user);
    const scopedQuery = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const data = await Segment.findOneAndUpdate(
      scopedQuery,
      { cachedCounts: { total: resolved.totalMembers, contacts: resolved.contacts.length, leads: resolved.leads.length } },
      { new: true }
    );
    if (!data) return res.status(404).json({ success: false, message: 'Segment not found' });
    res.json({ success: true, data });
  } catch (e) {
    res.status(e.status || 500).json({ success: false, message: e.message });
  }
};