const mongoose = require('mongoose');
const Lead = require('../../models/Lead');
const Employee = require('../../models/Employee');
const Client = require('../../models/Client');
const Deal = require('../../models/Deal');
const FollowUp = require('../../models/FollowUp');
const Notification = require('../../models/Notification');
const { executeWorkflowEngine } = require('../workflowController');
const { applyTenantScope, getTenantCompanyId, resolveCreatorCompanyId } = require('../../utils/tenantHelper');
const { ensureEmployeeForUser } = require('../../utils/employeeHelper');
const { getIstDayRange, getIstTimestampRange, parseFollowUpDate, recordLeadRemarkAndFollowUp } = require('../../utils/followUpSync');
const { intakeLeadWithRouting } = require('../../utils/leadIntake');
const { sanitizeCustomFields } = require('../../utils/customFieldSanitizer');
const logActivity = require('../../utils/activityLogger');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });
const roleSlug = (user) => typeof user?.role === 'object' ? user.role?.slug : user?.role;
const isSalesRep = (user) => roleSlug(user) === 'sales_employee' ||
  (roleSlug(user) === 'employee' && user.department?.toLowerCase() === 'sales');
const canManageSalesTeam = (user) => roleSlug(user) === 'super_admin';

const populateAssignedTo = (query) => query.populate({
  path: 'assignedTo',
  select: 'user employeeId department designation',
  populate: { path: 'user', select: 'name email' },
});

const populateLeadRelations = (query) => populateAssignedTo(query)
  .populate('campaign', 'name')
  .populate('course', 'name code baseFee duration')
  .populate('batch', 'name startDate endDate schedule capacity status')
  .populate('convertedToClient', 'name company status')
  .populate('convertedToDeal', 'title stage status value')
  .populate('convertedToStudent', 'studentId name status enrollmentDate')
  .populate('notes.addedBy', 'name email')
  .populate('communicationHistory.addedBy', 'name email')
  .populate('lastRemark.addedBy', 'name email');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getCurrentEmployee = (user) => Employee.findOne({ user: user._id, deletedAt: null });

const getSalesRepAssignment = async (user) => {
  let employee = await getCurrentEmployee(user);
  if (!employee) {
    employee = await ensureEmployeeForUser(user).catch(() => null);
  }
  return employee ? [employee._id, user._id] : [user._id];
};

const getOwnLeadAssignment = async (user) => {
  if (isSalesRep(user)) return getSalesRepAssignment(user);
  let employee = await getCurrentEmployee(user);
  if (!employee) {
    employee = await ensureEmployeeForUser(user).catch(() => null);
  }
  return employee ? [employee._id, user._id] : [user._id];
};

const addAndCondition = (query, condition) => {
  query.$and = [...(query.$and || []), condition];
};

const buildLeadListQuery = async (req) => {
  const {
    page = 1,
    limit = 50,
    search,
    status,
    source,
    campaign,
    owner,
    myLeads,
    instituteInquiry,
    industry,
    followUpBucket,
    dateFrom,
    dateTo,
    dateField = 'createdAt',
    touchedToday,
    sortBy,
  } = req.query;
  const query = { isDeleted: { $ne: true } };
  if (industry) query.industry = industry;
  if (instituteInquiry === 'true') query.isInstituteInquiry = true;
  else if (instituteInquiry === 'false') query.isInstituteInquiry = { $ne: true };
  if (search) {
    const rx = { $regex: escapeRegex(search.trim()), $options: 'i' };
    addAndCondition(query, {
      $or: [
        { name: rx },
        { phone: rx },
        { email: rx },
        { company: rx },
        { courseInterested: rx },
      ],
    });
  }
  if (status) query.status = status;
  if (source) query.source = source;
  if (campaign) query.campaign = campaign;

  if (followUpBucket) {
    const { start, next } = getIstDayRange();
    if (!status) {
      query.status = { $nin: ['converted', 'lost'] };
    }
    if (followUpBucket === 'today') {
      addAndCondition(query, { followUpDate: { $gte: start, $lt: next } });
    } else if (followUpBucket === 'tomorrow') {
      const dayAfter = new Date(next);
      dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
      addAndCondition(query, { followUpDate: { $gte: next, $lt: dayAfter } });
    } else if (followUpBucket === 'overdue') {
      addAndCondition(query, { followUpDate: { $ne: null, $lt: start } });
    } else if (followUpBucket === 'upcoming') {
      addAndCondition(query, { followUpDate: { $gte: next } });
    } else if (followUpBucket === 'unscheduled') {
      addAndCondition(query, { followUpDate: null });
    }
  }

  if (!canManageSalesTeam(req.user)) {
    const ownIds = await getOwnLeadAssignment(req.user);
    addAndCondition(query, {
      $or: [
        { assignedTo: { $in: ownIds } },
        { createdBy: req.user._id },
      ],
    });
  } else if (myLeads === 'true') {
    const employee = await getCurrentEmployee(req.user) || await ensureEmployeeForUser(req.user).catch(() => null);
    const ownIds = employee ? [employee._id, req.user._id] : [req.user._id];
    addAndCondition(query, {
      $or: [
        { assignedTo: { $in: ownIds } },
        { createdBy: req.user._id },
      ],
    });
  } else if (owner && owner !== 'all' && canManageSalesTeam(req.user)) {
    query.assignedTo = owner;
  }

  if (touchedToday === 'true') {
    const { winStart, winEnd } = getIstTimestampRange(null, null);
    const winRange = { $gte: winStart, $lt: winEnd };
    addAndCondition(query, {
      $or: [
        { lastActivityDate: winRange },
        { 'notes.addedAt': winRange },
        { 'communicationHistory.date': winRange },
      ],
    });
  } else if (dateFrom || dateTo) {
    const { winStart, winEnd, schedStart, schedEnd } = getIstTimestampRange(dateFrom, dateTo);
    const winRange = { $gte: winStart, $lt: winEnd };
    if (dateField === 'activity') {
      addAndCondition(query, {
        $or: [
          { lastActivityDate: winRange },
          { 'notes.addedAt': winRange },
          { 'communicationHistory.date': winRange },
        ],
      });
    } else if (dateField === 'followUpDate') {
      addAndCondition(query, { followUpDate: { $gte: schedStart, $lt: schedEnd } });
    } else {
      addAndCondition(query, { createdAt: winRange });
    }
  }

  const scopedQuery = await applyTenantScope(query, req.user, 'lead');
  const sortMap = {
    newest: { createdAt: -1 },
    oldest: { createdAt: 1 },
    'activity-recent': { lastActivityDate: -1, updatedAt: -1 },
    'value-high': { value: -1, createdAt: -1 },
    'followup-soon': { followUpDate: 1, createdAt: -1 },
  };
  return {
    query: scopedQuery,
    sortSpec: sortMap[sortBy] || { createdAt: -1 },
    page: Math.max(1, Number(page)),
    limit: Math.min(500, Math.max(1, Number(limit))),
  };
};

const leadAccessQuery = async (req, id) => {
  const query = { _id: id, isDeleted: { $ne: true } };
  if (!canManageSalesTeam(req.user)) {
    const ownIds = await getOwnLeadAssignment(req.user);
    addAndCondition(query, {
      $or: [
        { assignedTo: { $in: ownIds } },
        { createdBy: req.user._id },
      ],
    });
  }
  return applyTenantScope(query, req.user, 'lead');
};

const findEmployeeAssignee = async (value) => {
  if (!value) return null;
  const employeeValue = typeof value === 'object' ? value._id : value;
  if (mongoose.isValidObjectId(employeeValue)) {
    const byId = await Employee.findOne({ _id: employeeValue, deletedAt: null });
    if (byId) return byId;
  }
  return Employee.findOne({ employeeId: employeeValue, deletedAt: null });
};

exports.getLeadOwners = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers can view the owner list' });
  }
  try {
    const ownerFilter = await applyTenantScope(
      { department: { $regex: /sales/i }, status: 'active', deletedAt: null },
      req.user,
      'employee'
    );
    const employees = await Employee.find(ownerFilter)
      .select('user employeeId department designation')
      .populate('user', 'name email')
      .sort({ employeeId: 1 })
      .lean();
    res.json({ success: true, data: employees });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getLeads = async (req, res) => {
  try {
    const { query, sortSpec, page, limit } = await buildLeadListQuery(req);

    // Compute status counts for summary widgets (matching all filters except status)
    // Cast string ObjectIds because aggregate() $match does not auto-cast like find()
    const summaryMatch = { ...query };
    delete summaryMatch.status;
    ['assignedTo', 'campaign', 'tenantCompany', 'createdBy'].forEach((k) => {
      if (typeof summaryMatch[k] === 'string' && mongoose.isValidObjectId(summaryMatch[k])) {
        summaryMatch[k] = new mongoose.Types.ObjectId(summaryMatch[k]);
      }
    });

    const [data, total, statusAgg] = await Promise.all([
      populateAssignedTo(
        Lead.find(query)
          .populate('course', 'name code baseFee duration')
          .populate('batch', 'name startDate endDate schedule capacity status')
          .populate('convertedToStudent', 'studentId name status')
          .populate('lastRemark.addedBy', 'name email')
          .populate('notes.addedBy', 'name email')
          .sort(sortSpec || { createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
      ).lean(),
      Lead.countDocuments(query),
      Lead.aggregate([
        { $match: summaryMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
    ]);

    const summary = { total: 0, filteredTotal: total, new: 0, contacted: 0, qualified: 0, converted: 0, lost: 0 };
    (statusAgg || []).forEach(item => {
      if (item._id && summary[item._id] !== undefined) {
        summary[item._id] = item.count;
      }
      summary.total += item.count || 0;
    });

    const { applyLeadMaskingIfNeeded } = require('../../utils/privacyMask');
    const safeData = await applyLeadMaskingIfNeeded(data, req.user);

    res.json({
      success: true,
      data: safeData,
      total,
      page,
      pages: Math.ceil(total / limit),
      limit: Number(limit),
      summary,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getLead = async (req, res) => {
  try {
    const data = await populateLeadRelations(
      Lead.findOne(await leadAccessQuery(req, req.params.id))
    );
    if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });
    const { applyLeadMaskingIfNeeded } = require('../../utils/privacyMask');
    const safeData = await applyLeadMaskingIfNeeded(data, req.user);
    res.json({ success: true, data: safeData });
  } catch (error) {
    sendError(res, error);
  }
};

exports.createLead = async (req, res) => {
  try {
    const isSuperAdmin = roleSlug(req.user) === 'super_admin';
    let leadCompanyId = await resolveCreatorCompanyId(req.user);
    const body = { ...(req.body || {}) };
    delete body._id;
    delete body.tenantCompany;
    delete body.createdBy;
    delete body.isDeleted;
    if (body.phone) {
      const { getPhoneValidationError } = require('../../utils/validators');
      const phoneErr = getPhoneValidationError(body.phone, { label: 'Phone number' });
      if (phoneErr) return res.status(400).json({ success: false, message: phoneErr });
    }
    if (body.value !== undefined && body.value !== '') {
      const { validateNonNegativeNumber } = require('../../utils/validators');
      const valErr = validateNonNegativeNumber(body.value, 'Lead value', { allowZero: true });
      if (valErr) return res.status(400).json({ success: false, message: valErr });
    }
    if (body.customFields !== undefined) {
      body.customFields = sanitizeCustomFields(body.customFields);
    }
    const leadData = { ...body, tenantCompany: leadCompanyId || null, createdBy: req.user._id };
    if (!canManageSalesTeam(req.user)) {
      const [employeeId] = await getOwnLeadAssignment(req.user);
      leadData.assignedTo = employeeId;
    } else if (canManageSalesTeam(req.user) && Object.prototype.hasOwnProperty.call(leadData, 'assignedTo')) {
      if (leadData.assignedTo) {
        const employee = await findEmployeeAssignee(leadData.assignedTo);
        if (!employee || (!isSuperAdmin && leadCompanyId && String(employee.company || '') !== String(leadCompanyId))) {
          return res.status(400).json({ success: false, message: 'Sales owner not found' });
        }
        leadData.assignedTo = employee._id;
        if (isSuperAdmin && employee.company) {
          leadCompanyId = employee.company._id ? employee.company._id.toString() : employee.company.toString();
          leadData.tenantCompany = leadCompanyId;
        }
      } else {
        leadData.assignedTo = null;
      }
    } else {
      delete leadData.assignedTo;
      const employee = await getCurrentEmployee(req.user);
      if (employee?.department === 'Sales') leadData.assignedTo = employee._id;
    }
    // Enforce tenant company subscription quota for active leads
    if (leadCompanyId) {
      const Company = require('../../models/Company');
      const SubscriptionPlan = require('../../models/SubscriptionPlan');
      const company = await Company.findById(leadCompanyId).populate('subscription.plan');
      if (company) {
        const plan = company.subscription?.plan || await SubscriptionPlan.findOne({ slug: company.subscription?.planSlug || 'starter' });
        const maxLeads = plan?.limits?.maxLeads ?? (company.subscription?.planSlug === 'starter' ? 1000 : 10000);
        const currentCount = await Lead.countDocuments({ tenantCompany: leadCompanyId, isDeleted: { $ne: true } });
        if (currentCount >= maxLeads) {
          return res.status(403).json({
            success: false,
            code: 'QUOTA_EXCEEDED',
            message: `Subscription Lead Limit Reached: Your current plan (${plan?.name || 'Starter'}) allows up to ${maxLeads.toLocaleString()} active leads. Please upgrade your subscription to add more leads.`,
          });
        }
      }
    }

    const parsedFollowUpDate = req.body.followUpDate ? parseFollowUpDate(req.body.followUpDate) : null;
    if (parsedFollowUpDate) {
      leadData.followUpDate = parsedFollowUpDate;
      leadData.followUpTime = String(req.body.followUpTime || '').trim();
    } else {
      delete leadData.followUpDate;
    }
    const initialRemarkText = String(req.body.initialRemark || '').trim();
    delete leadData.initialRemark;
    if (initialRemarkText && !Array.isArray(leadData.notes)) {
      leadData.notes = [{
        content: initialRemarkText,
        remarkType: parsedFollowUpDate ? 'followup' : 'remark',
        nextFollowUpDate: parsedFollowUpDate,
        nextFollowUpTime: leadData.followUpTime || '',
        addedBy: req.user._id,
        addedByEmployeeName: req.user?.name || req.user?.email || 'Team Member',
        addedAt: new Date(),
      }];
      leadData.lastRemark = {
        content: initialRemarkText,
        remarkType: parsedFollowUpDate ? 'followup' : 'remark',
        addedBy: req.user._id,
        addedByName: req.user?.name || req.user?.email || 'Team Member',
        addedAt: new Date(),
        nextFollowUpDate: parsedFollowUpDate,
        nextFollowUpTime: leadData.followUpTime || '',
      };
    }

    const { isDuplicate, lead: data, roundRobinAssigned } = await intakeLeadWithRouting({
      leadFields: leadData,
      companyId: leadCompanyId,
      sourceLabel: 'CRM Entry',
      actorUser: req.user,
      skipDuplicateGuard: Boolean(req.body.allowDuplicate),
      skipRoundRobin: Boolean(leadData.assignedTo),
    });

    if (isDuplicate) {
      await data.populate({
        path: 'assignedTo',
        select: 'user employeeId department designation',
        populate: { path: 'user', select: 'name email' },
      });
      return res.status(200).json({
        success: true,
        isDuplicate: true,
        data,
        message: 'Duplicate Guard matched an existing lead and logged a Re-inquiry remark.',
      });
    }

    if (parsedFollowUpDate && typeof FollowUp.create === 'function') {
      await FollowUp.create({
        company: data.tenantCompany || leadCompanyId || null,
        type: 'lead',
        relatedId: data._id,
        title: `Follow-up: ${data.name}`,
        description: initialRemarkText || '',
        scheduledDate: parsedFollowUpDate,
        scheduledTime: String(req.body.followUpTime || '').trim(),
        typeOfFollowUp: 'call',
        assignedTo: data.assignedTo || null,
        createdBy: req.user._id,
      }).catch(() => {});
    }

    await data.populate({
      path: 'assignedTo',
      select: 'user employeeId department designation',
      populate: { path: 'user', select: 'name email' },
    });

    // Execute active automation workflows asynchronously without blocking response
    executeWorkflowEngine('lead_created', data).catch(err => console.warn('Workflow execution warning:', err.message));

    res.status(201).json({ success: true, roundRobinAssigned, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateLead = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const leadCompanyId = await getTenantCompanyId(req.user);
    const updates = { ...(req.body || {}), updatedAt: new Date() };
    delete updates._id;
    delete updates.tenantCompany;
    delete updates.createdBy;
    delete updates.isDeleted;
    if (Object.prototype.hasOwnProperty.call(updates, 'customFields')) {
      updates.customFields = sanitizeCustomFields(updates.customFields);
    }
    const initialRemarkText = String(updates.initialRemark || '').trim();
    delete updates.initialRemark;
    if (Object.prototype.hasOwnProperty.call(updates, 'followUpDate')) {
      updates.followUpDate = updates.followUpDate ? parseFollowUpDate(updates.followUpDate) : null;
      if (!updates.followUpDate) updates.followUpTime = '';
    }
    if (!canManageSalesTeam(req.user)) delete updates.assignedTo;
    else if (Object.prototype.hasOwnProperty.call(updates, 'assignedTo')) {
      if (updates.assignedTo) {
        const employee = await findEmployeeAssignee(updates.assignedTo);
        if (!employee || (leadCompanyId && String(employee.company || '') !== String(leadCompanyId))) {
          return res.status(400).json({ success: false, message: 'Sales owner not found' });
        }
        updates.assignedTo = employee._id;
      } else {
        updates.assignedTo = null;
      }
    }
    if (updates.phone) {
      const { getPhoneValidationError } = require('../../utils/validators');
      const phoneErr = getPhoneValidationError(updates.phone, { label: 'Phone number' });
      if (phoneErr) return res.status(400).json({ success: false, message: phoneErr });
    }
    if (updates.value !== undefined && updates.value !== '') {
      const { validateNonNegativeNumber } = require('../../utils/validators');
      const valErr = validateNonNegativeNumber(updates.value, 'Lead value', { allowZero: true });
      if (valErr) return res.status(400).json({ success: false, message: valErr });
    }
    const existingLeadDoc = await Lead.findOne(await leadAccessQuery(req, req.params.id))
      .select('followUpDate followUpTime')
      .lean();
    if (!existingLeadDoc) return res.status(404).json({ success: false, message: 'Lead not found' });

    const data = await Lead.findOneAndUpdate(await leadAccessQuery(req, req.params.id), updates, {
      new: true,
      runValidators: true,
    });
    if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });

    const prevDateIso = existingLeadDoc.followUpDate ? new Date(existingLeadDoc.followUpDate).toISOString().slice(0, 10) : '';
    const nextDateIso = updates.followUpDate ? new Date(updates.followUpDate).toISOString().slice(0, 10) : prevDateIso;
    const followUpChanged = Object.prototype.hasOwnProperty.call(updates, 'followUpDate') && Boolean(updates.followUpDate) &&
      (nextDateIso !== prevDateIso || (updates.followUpTime !== undefined && String(updates.followUpTime || '') !== String(existingLeadDoc.followUpTime || '')));

    if (initialRemarkText || followUpChanged) {
      await recordLeadRemarkAndFollowUp({
        lead: data,
        user: req.user,
        content: initialRemarkText || '',
        remarkType: followUpChanged ? 'followup' : 'remark',
        nextFollowUpDate: followUpChanged ? updates.followUpDate : null,
        nextFollowUpTime: followUpChanged ? (data.followUpTime || '') : '',
        createFollowUpTask: followUpChanged,
        completePreviousPending: false,
      }).catch(() => {});
    }

    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteLead = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers can delete leads' });
  }
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const data = await Lead.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'lead'),
      { isDeleted: true, updatedAt: new Date() },
      { new: true },
    );
    if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });
    await logActivity(req.user._id, 'delete', 'sales', 'Lead', data._id, { name: data.name, phone: data.phone }, req.ip);
    res.json({ success: true, data, message: 'Lead deleted' });
  } catch (error) {
    sendError(res, error);
  }
};

exports.assignLead = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers can assign leads' });
  }
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const leadCompanyId = await getTenantCompanyId(req.user);
    const assignment = req.body.employeeId || req.body.assignedTo;
    const employee = await findEmployeeAssignee(assignment);
    if (assignment && (!employee || (leadCompanyId && String(employee.company || '') !== String(leadCompanyId)))) {
      return res.status(400).json({ success: false, message: 'Sales owner not found' });
    }
    const data = await Lead.findOneAndUpdate(
      await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'lead'),
      { assignedTo: employee?._id || null, updatedAt: new Date() },
      { new: true },
    );
    if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });
    if (typeof FollowUp.updateMany === 'function') {
      await FollowUp.updateMany(
        { type: 'lead', relatedId: data._id, status: { $in: ['pending', 'overdue'] } },
        { $set: { assignedTo: employee?._id || null, updatedAt: new Date() } }
      ).catch(() => {});
    }
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.changeStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const nextStatus = String(req.body?.status || '').trim();
    const previous = req.body?.previousStatus;
    const { expectedUpdate, expectedSession } = req.body || {};
    const queued = expectedUpdate !== undefined || expectedSession !== undefined;
    if (queued && (!req.sessionId || expectedSession !== String(req.sessionId))) {
      return res.status(403).json({ success: false, message: 'Session changed. Review this lead again.' });
    }
    if (queued && (previous === undefined || previous === nextStatus || typeof expectedUpdate !== 'string' || !Number.isFinite(Date.parse(expectedUpdate)))) {
      return res.status(400).json({ success: false, message: 'Invalid queued change' });
    }
    const allowed = Lead.schema.path('status').enumValues;
    if (!allowed.includes(nextStatus) || (previous !== undefined && !allowed.includes(previous))) {
      return res.status(400).json({ success: false, message: 'Invalid lead stage' });
    }
    const scope = await leadAccessQuery(req, req.params.id);
    const now = new Date();
    const actorName = req.user?.name || req.user?.email || 'Team Member';
    const data = await Lead.findOneAndUpdate(
      previous === undefined ? scope : { $and: [scope, { status: previous, ...(queued && { updatedAt: new Date(expectedUpdate) }) }] },
      {
        $set: {
          status: nextStatus,
          lastActivityDate: now,
          updatedAt: now,
        },
        $push: {
          notes: {
            content: `Lead stage updated to ${nextStatus}`,
            remarkType: 'status_change',
            statusSnapshot: nextStatus,
            addedBy: req.user._id,
            addedByEmployeeName: actorName,
            addedAt: now,
          },
        },
      },
      { new: true, runValidators: true },
    );
    if (data && previous !== undefined && previous !== nextStatus && data.tenantCompany) {
      await executeWorkflowEngine('lead_status_changed', data, { previous });
    }
    let autoDeal = null;
    if (data && nextStatus === 'converted' && !data.convertedToDeal) {
      try {
        const tenantCompanyId = data.tenantCompany || (await getTenantCompanyId(req.user)) || null;
        const emp = data.assignedTo ? await Employee.findById(data.assignedTo).select('user').lean() : null;
        const rawSource = String(data.source || 'other').toLowerCase();
        const allowedSources = new Set(['website', 'referral', 'social', 'email', 'cold-call', 'event', 'ads', 'other']);
        const safeSource = allowedSources.has(rawSource)
          ? rawSource
          : ['meta', 'facebook', 'instagram', 'indiamart', 'justdial'].includes(rawSource)
            ? 'ads'
            : 'other';

        autoDeal = await Deal.create({
          tenantCompany: tenantCompanyId,
          title: `${data.name || 'Lead'} Deal`,
          name: data.name || 'Lead',
          leadId: data._id,
          contactName: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          company: data.company || '',
          value: Number(data.value || data.budget || 0) || 0,
          currency: data.currency || 'INR',
          source: safeSource,
          description: data.description || '',
          notes: Array.isArray(data.notes) ? data.notes.slice(-10) : [],
          assignedTo: emp?.user || req.user._id,
          createdBy: req.user._id,
        });
        await Lead.updateOne(
          { _id: data._id },
          { $set: { convertedToDeal: autoDeal._id, conversionDate: data.conversionDate || now } }
        );
        data.convertedToDeal = autoDeal._id;
        await FollowUp.updateMany(
          { type: 'lead', relatedId: data._id, status: { $in: ['pending', 'overdue'] } },
          { $set: { status: 'completed', completedAt: now, outcome: 'Lead moved to converted — Deal created in Pipeline' } }
        );
      } catch (autoErr) {
        console.warn('Auto-create Deal on converted status warning:', autoErr.message);
      }
    }
    if (!data && queued && await Lead.exists({ $and: [scope, { status: nextStatus }] })) {
      return res.json({ success: true, alreadyApplied: true });
    }
    if (!data && previous !== undefined && await Lead.exists(scope)) {
      return res.status(409).json({ success: false, message: 'Stage changed elsewhere. Review the refreshed board.' });
    }
    if (!data) return res.status(404).json({ success: false, message: 'Lead not found' });
    const { applyLeadMaskingIfNeeded } = require('../../utils/privacyMask');
    const safeData = await applyLeadMaskingIfNeeded(data, req.user);
    res.json({
      success: true,
      data: safeData,
      ...(autoDeal ? { autoDealId: autoDeal._id, message: 'Lead converted and Deal auto-created in Pipeline!' } : {}),
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.addNote = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const lead = await Lead.findOne(await leadAccessQuery(req, req.params.id));
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const { followUp } = await recordLeadRemarkAndFollowUp({
      lead,
      user: req.user,
      content: req.body.content,
      remarkType: req.body.remarkType || 'remark',
      outcome: req.body.outcome || '',
      nextFollowUpDate: req.body.nextFollowUpDate || null,
      nextFollowUpTime: req.body.nextFollowUpTime || '',
      nextFollowUpTitle: req.body.nextFollowUpTitle || '',
      assignedTo: req.body.assignedTo || null,
      leadStatus: req.body.status || '',
      leadTemperature: req.body.leadTemperature || '',
      createFollowUpTask: req.body.createFollowUpTask !== false,
      completePreviousPending: Boolean(req.body.completePreviousPending),
    });

    const populated = await populateLeadRelations(Lead.findById(lead._id));
    res.json({ success: true, data: populated, followUp });
  } catch (error) {
    sendError(res, error);
  }
};

exports.addCommunication = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const lead = await Lead.findOne(await leadAccessQuery(req, req.params.id));
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const commEntry = {
      type: req.body.type || 'call',
      description: req.body.description || req.body.notes || '',
      outcome: req.body.outcome || '',
      notes: req.body.notes || '',
      duration: req.body.duration,
      direction: req.body.direction,
      date: req.body.date || req.body.timestamp || new Date(),
      addedBy: req.user._id,
    };

    lead.communicationHistory.push(commEntry);

    let followUp = null;
    if (req.body.notes || req.body.outcome || req.body.nextFollowUpDate || req.body.status || req.body.leadTemperature) {
      const remarkType = ['call', 'whatsapp', 'email', 'meeting'].includes(req.body.type)
        ? req.body.type
        : 'call';
      const syncResult = await recordLeadRemarkAndFollowUp({
        lead,
        user: req.user,
        content: req.body.notes || (req.body.outcome ? `Call outcome: ${req.body.outcome}` : ''),
        remarkType,
        outcome: req.body.outcome || '',
        nextFollowUpDate: req.body.nextFollowUpDate || null,
        nextFollowUpTime: req.body.nextFollowUpTime || '',
        nextFollowUpTitle: req.body.nextFollowUpTitle || '',
        leadStatus: req.body.status || '',
        leadTemperature: req.body.leadTemperature || '',
        createFollowUpTask: Boolean(req.body.nextFollowUpDate),
        completePreviousPending: Boolean(req.body.completePreviousPending),
      });
      followUp = syncResult.followUp;
    } else {
      lead.lastActivityDate = new Date();
      lead.updatedAt = new Date();
      await lead.save();
    }

    const populated = await populateLeadRelations(Lead.findById(lead._id));
    res.json({ success: true, data: populated, followUp });
  } catch (error) {
    sendError(res, error);
  }
};

exports.convertLead = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lead id' });
    }
    const lead = await Lead.findOne(await leadAccessQuery(req, req.params.id));
    if (!lead) return res.status(404).json({ success: false, message: 'Lead not found' });

    const {
      conversionMode = 'both', // 'both' | 'client' | 'deal'
      createAccount,
      createDeal,
      accountName,
      company,
      title,
      dealValue,
      currency,
      requirement,
      expectedCloseDate,
      contactFirstName,
      contactLastName,
    } = req.body || {};

    const wantClient = createAccount !== undefined ? Boolean(createAccount) : conversionMode !== 'deal';
    const wantDeal = createDeal !== undefined ? Boolean(createDeal) : conversionMode !== 'client';
    if (!wantClient && !wantDeal) {
      return res.status(400).json({ success: false, message: 'Select Client, Deal, or both to convert this lead.' });
    }

    // Prevent duplicate creation on repeated convert clicks
    let client = lead.convertedToClient ? await Client.findById(lead.convertedToClient) : null;
    let deal = lead.convertedToDeal ? await Deal.findById(lead.convertedToDeal) : null;
    if ((wantClient && client) && (!wantDeal || deal)) {
      const populatedLead = await populateLeadRelations(Lead.findById(lead._id));
      return res.json({
        success: true,
        alreadyConverted: true,
        message: 'Lead is already converted.',
        data: { lead: populatedLead, client, deal },
      });
    }

    const tenantCompanyId = lead.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    const fullName = [contactFirstName, contactLastName].filter(Boolean).join(' ').trim() || lead.name;
    const resolvedCompany = String(accountName || company || lead.company || '').trim();
    const resolvedValue = Number.isFinite(Number(dealValue)) && Number(dealValue) >= 0 && dealValue !== '' && dealValue !== null && dealValue !== undefined
      ? Number(dealValue)
      : (lead.value || 0);
    const resolvedCurrency = currency || lead.currency || 'INR';

    const carriedNotes = Array.isArray(lead.notes)
      ? lead.notes.map((n) => ({
          content: n.content,
          addedBy: n.addedBy || req.user._id,
          addedAt: n.addedAt || new Date(),
        }))
      : [];

    if (wantClient && !client) {
      client = await Client.create({
        tenantCompany: tenantCompanyId,
        company: resolvedCompany,
        name: fullName,
        email: lead.email || '',
        phone: lead.phone || '',
        industry: lead.industry || '',
        assignedTo: lead.assignedTo || null,
        status: wantDeal ? 'prospect' : 'active',
        createdBy: req.user._id,
        notes: [
          ...carriedNotes,
          { content: `Converted from Lead (${lead.source || 'CRM'})`, addedBy: req.user._id, addedAt: new Date() },
        ],
      });
    }

    if (wantDeal && !deal) {
      const employee = lead.assignedTo ? await Employee.findById(lead.assignedTo).select('user') : null;
      const validCloseDate = expectedCloseDate && !Number.isNaN(new Date(expectedCloseDate).getTime())
        ? new Date(expectedCloseDate)
        : undefined;
      deal = await Deal.create({
        tenantCompany: tenantCompanyId,
        title: String(title || '').trim() || `${fullName} Deal`,
        name: fullName,
        leadId: lead._id,
        client: client ? client._id : null,
        contactName: fullName,
        email: lead.email || '',
        phone: lead.phone || '',
        company: resolvedCompany,
        value: resolvedValue,
        currency: resolvedCurrency,
        source: lead.source || 'other',
        description: requirement || lead.description || '',
        ...(validCloseDate ? { expectedCloseDate: validCloseDate } : {}),
        notes: carriedNotes,
        assignedTo: employee?.user || req.user._id,
        createdBy: req.user._id,
      });

      if (client) {
        await Client.findByIdAndUpdate(client._id, {
          $addToSet: { linkedDeals: deal._id },
          updatedAt: new Date(),
        });
      }
    }

    if (client) lead.convertedToClient = client._id;
    if (deal) lead.convertedToDeal = deal._id;
    lead.status = 'converted';
    lead.conversionDate = lead.conversionDate || new Date();
    lead.isReadOnly = true;
    await lead.save();

    // Mark any open Lead follow-ups as completed so they don't keep nagging after conversion
    await FollowUp.updateMany(
      { type: 'lead', relatedId: lead._id, status: { $in: ['pending', 'overdue'] } },
      { $set: { status: 'completed', completedAt: new Date(), outcome: 'Lead converted' } }
    );

    const populatedLead = await populateLeadRelations(Lead.findById(lead._id));
    res.status(201).json({
      success: true,
      message: client && deal
        ? 'Lead converted to Client and Deal!'
        : client
          ? 'Lead converted to Client!'
          : 'Lead converted to Deal!',
      data: { lead: populatedLead, client, deal },
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.bulkAssignLeads = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers or Admins can bulk assign leads' });
  }
  try {
    const { leadIds, employeeId, assignedTo } = req.body;
    const validLeadIds = Array.isArray(leadIds) ? leadIds.filter((id) => mongoose.isValidObjectId(id)) : [];
    if (validLeadIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide an array of lead IDs to assign' });
    }

    const leadCompanyId = await getTenantCompanyId(req.user);
    const target = employeeId || assignedTo;
    let employee = null;
    if (target) {
      employee = await findEmployeeAssignee(target);
      if (!employee || (leadCompanyId && String(employee.company || '') !== String(leadCompanyId))) {
        return res.status(404).json({ success: false, message: 'Assigned employee was not found' });
      }
    }

    const assignedEmployeeId = employee ? employee._id : null;
    const scopedFilter = await applyTenantScope({ _id: { $in: validLeadIds }, isDeleted: { $ne: true } }, req.user, 'lead');
    const result = await Lead.updateMany(
      scopedFilter,
      { assignedTo: assignedEmployeeId, updatedAt: new Date() }
    );
    if (typeof FollowUp.updateMany === 'function') {
      await FollowUp.updateMany(
        { type: 'lead', relatedId: { $in: validLeadIds }, status: { $in: ['pending', 'overdue'] } },
        { $set: { assignedTo: assignedEmployeeId, updatedAt: new Date() } }
      ).catch(() => {});
    }

    // Send in-app notification to employee's user if assigned
    if (employee?.user) {
      await Notification.create({
        user: employee.user,
        title: '🎯 Leads Assigned',
        message: `${validLeadIds.length} lead(s) have been assigned to you by Admin.`,
        type: 'reminder',
        actionUrl: '/sales/leads',
      }).catch(() => {});
    }

    res.json({
      success: true,
      modifiedCount: result.modifiedCount,
      message: `Successfully assigned ${result.modifiedCount} lead(s) to ${employee?.user?.name || employee?.employeeId || 'Unassigned'}.`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.bulkUpdateStatus = async (req, res) => {
  try {
    const { leadIds, status } = req.body;
    const validLeadIds = Array.isArray(leadIds) ? leadIds.filter((id) => mongoose.isValidObjectId(id)) : [];
    if (validLeadIds.length === 0 || !status) {
      return res.status(400).json({ success: false, message: 'Please provide lead IDs and new status' });
    }

    const baseQuery = { _id: { $in: validLeadIds }, isDeleted: { $ne: true } };
    if (!canManageSalesTeam(req.user)) {
      const ownIds = await getOwnLeadAssignment(req.user);
      addAndCondition(baseQuery, {
        $or: [
          { assignedTo: { $in: ownIds } },
          { createdBy: req.user._id },
        ],
      });
    }
    const query = await applyTenantScope(baseQuery, req.user, 'lead');

    const now = new Date();
    const result = await Lead.updateMany(query, { status, lastActivityDate: now, updatedAt: now });
    res.json({
      success: true,
      modifiedCount: result.modifiedCount,
      message: `Successfully updated status to "${status}" for ${result.modifiedCount} lead(s).`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.bulkDeleteLeads = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Sales managers or Admins can bulk delete leads' });
  }
  try {
    const { leadIds } = req.body;
    const validLeadIds = Array.isArray(leadIds) ? leadIds.filter((id) => mongoose.isValidObjectId(id)) : [];
    if (validLeadIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide lead IDs to delete' });
    }

    const scopedFilter = await applyTenantScope(
      { _id: { $in: validLeadIds }, isDeleted: { $ne: true } },
      req.user,
      'lead'
    );
    const result = await Lead.updateMany(
      scopedFilter,
      { isDeleted: true, updatedAt: new Date() }
    );

    await logActivity(
      req.user._id,
      'delete',
      'sales',
      'LeadBulk',
      null,
      { count: result.modifiedCount, leadIds: validLeadIds.slice(0, 20) },
      req.ip
    );

    res.json({
      success: true,
      modifiedCount: result.modifiedCount,
      message: `Successfully deleted ${result.modifiedCount} lead(s).`,
    });
  } catch (error) {
    sendError(res, error);
  }
};
