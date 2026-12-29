const mongoose = require('mongoose');
const FollowUp = require('../../models/FollowUp');
const Lead = require('../../models/Lead');
const Client = require('../../models/Client');
const Deal = require('../../models/Deal');
const Employee = require('../../models/Employee');
const Notification = require('../../models/Notification');
const {
  getIstDayRange,
  getIstTimestampRange,
  parseFollowUpDate,
  findEmployeeRecord,
  recordLeadRemarkAndFollowUp,
} = require('../../utils/followUpSync');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });
const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const canManageSalesTeam = (user) => getRoleSlug(user) === 'super_admin';

const getOwnEmployeeScope = async (user) => {
  const emp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
  return emp ? [emp._id, user._id] : [user._id];
};

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const populateAssignee = (query) => query.populate({
  path: 'assignedTo',
  select: 'user employeeId department designation',
  populate: { path: 'user', select: 'name email avatar' },
}).populate('createdBy', 'name email');

const hydrateFollowUps = async (items) => {
  if (!Array.isArray(items) || items.length === 0) return items;

  const leadIds = [];
  const clientIds = [];
  const dealIds = [];

  for (const item of items) {
    const relId = item?.relatedId?._id || item?.relatedId;
    if (!relId) continue;
    if (item.type === 'lead') leadIds.push(relId);
    else if (item.type === 'client') clientIds.push(relId);
    else if (item.type === 'deal') dealIds.push(relId);
  }

  const [leads, clients, deals] = await Promise.all([
    leadIds.length > 0
      ? Lead.find({ _id: { $in: leadIds } })
          .select('name phone email company status leadTemperature followUpDate followUpTime assignedTo lastRemark notes')
          .populate({
            path: 'assignedTo',
            select: 'user employeeId department',
            populate: { path: 'user', select: 'name email' },
          })
          .lean()
      : [],
    clientIds.length > 0
      ? Client.find({ _id: { $in: clientIds } })
          .select('name phone email company status')
          .lean()
      : [],
    dealIds.length > 0
      ? Deal.find({ _id: { $in: dealIds } })
          .select('title name company value stage assignedTo')
          .lean()
      : [],
  ]);

  const leadMap = new Map(
    leads.map((l) => {
      const notesCount = Array.isArray(l.notes) ? l.notes.length : 0;
      const latestNote = notesCount > 0 ? l.notes[notesCount - 1] : null;
      const hydrated = {
        ...l,
        notesCount,
        lastRemark: l.lastRemark?.content
          ? l.lastRemark
          : latestNote
            ? {
                content: latestNote.content,
                remarkType: latestNote.remarkType || 'remark',
                outcome: latestNote.outcome || '',
                addedByName: latestNote.addedByEmployeeName || '',
                addedAt: latestNote.addedAt,
              }
            : null,
      };
      delete hydrated.notes;
      return [String(l._id), hydrated];
    })
  );
  const clientMap = new Map(clients.map((c) => [String(c._id), c]));
  const dealMap = new Map(deals.map((d) => [String(d._id), d]));

  return items.map((item) => {
    const rawId = String(item?.relatedId?._id || item?.relatedId || '');
    let relatedEntity = null;
    if (item.type === 'lead') relatedEntity = leadMap.get(rawId) || null;
    else if (item.type === 'client') relatedEntity = clientMap.get(rawId) || null;
    else if (item.type === 'deal') relatedEntity = dealMap.get(rawId) || null;

    return {
      ...item,
      relatedId: relatedEntity || item.relatedId,
    };
  });
};

const syncLeadNextFollowUpDate = async (leadId) => {
  if (!leadId) return;
  const nextPending = await FollowUp.findOne({
    type: 'lead',
    relatedId: leadId,
    status: { $in: ['pending', 'overdue'] },
  })
    .sort({ scheduledDate: 1 })
    .select('scheduledDate scheduledTime');

  await Lead.findByIdAndUpdate(leadId, {
    followUpDate: nextPending?.scheduledDate || null,
    followUpTime: nextPending?.scheduledTime || '',
    updatedAt: new Date(),
  });
};

const syncInFlight = new Map();

const syncMissingLeadFollowUps = async (user, relatedId = null) => {
  const lockKey = `${user?._id || 'anon'}:${relatedId || 'all'}`;
  if (syncInFlight.has(lockKey)) {
    return syncInFlight.get(lockKey);
  }
  const job = (async () => {
  try {
    if (typeof Lead.find !== 'function' || typeof FollowUp.create !== 'function') return;
    let leadFilter = {
      isDeleted: { $ne: true },
      status: { $nin: ['converted', 'lost'] },
      followUpDate: { $ne: null },
    };
    if (relatedId) leadFilter._id = relatedId;
    if (user && !canManageSalesTeam(user)) {
      leadFilter.assignedTo = { $in: await getOwnEmployeeScope(user) };
    }
    if (user && typeof applyTenantScope === 'function') {
      leadFilter = await applyTenantScope(leadFilter, user, 'lead').catch(() => leadFilter);
    }

    const candidates = await Lead.find(leadFilter)
      .select('_id name tenantCompany followUpDate followUpTime assignedTo createdBy lastRemark')
      .sort({ followUpDate: 1 })
      .limit(100)
      .lean();

    if (!Array.isArray(candidates) || candidates.length === 0) return;

    const candidateIds = candidates.map((l) => l._id);
    const openFollowUps = await FollowUp.find({
      type: 'lead',
      relatedId: candidateIds.length === 1 ? candidateIds[0] : { $in: candidateIds },
      status: { $in: ['pending', 'overdue'] },
    })
      .select('relatedId')
      .lean();

    const coveredSet = new Set(
      (Array.isArray(openFollowUps) ? openFollowUps : []).map((f) => String(f.relatedId))
    );

    const missingLeads = candidates.filter((l) => l.followUpDate && !coveredSet.has(String(l._id)));
    if (missingLeads.length === 0) return;

    const userCompanyId = user?._id ? await getTenantCompanyId(user).catch(() => null) : null;
    await Promise.all(
      missingLeads.map((lead) =>
        FollowUp.create({
          company: lead.tenantCompany || userCompanyId || null,
          type: 'lead',
          relatedId: lead._id,
          title: `Follow-up: ${lead.name || 'Lead'}`,
          description: lead.lastRemark?.content || '',
          scheduledDate: lead.followUpDate,
          scheduledTime: lead.followUpTime || '',
          typeOfFollowUp: 'call',
          assignedTo: lead.assignedTo || null,
          createdBy: lead.createdBy || user?._id || null,
        }).catch(() => null)
      )
    );
  } catch {
    // Non-blocking sync safeguard
  }
  })();
  syncInFlight.set(lockKey, job);
  try {
    await job;
  } finally {
    syncInFlight.delete(lockKey);
  }
};

const getScopedEmployeeLeadIds = async (ownScope, user = null) => {
  try {
    if (typeof Lead.find !== 'function') return [];
    let leadQuery = {
      isDeleted: { $ne: true },
      assignedTo: { $in: ownScope },
    };
    if (user && typeof applyTenantScope === 'function') {
      leadQuery = await applyTenantScope(leadQuery, user, 'lead').catch(() => leadQuery);
    }
    const leads = await Lead.find(leadQuery)
      .select('_id')
      .limit(500)
      .lean();
    return Array.isArray(leads) ? leads.map((l) => l._id).filter(Boolean) : [];
  } catch {
    return [];
  }
};

const buildFollowUpQuery = async ({ status, type, search, bucket, assignedTo, relatedId, dateFrom, dateTo, dateMode = 'scheduled' }, user) => {
  const { start, next } = getIstDayRange();
  const query = {};
  const andConditions = [];

  if (type) query.type = type;
  if (relatedId) query.relatedId = relatedId;

  if (user && !canManageSalesTeam(user)) {
    const ownScope = await getOwnEmployeeScope(user);
    const ownLeadIds = await getScopedEmployeeLeadIds(ownScope, user);
    if (ownLeadIds.length > 0) {
      andConditions.push({
        $or: [
          { assignedTo: { $in: ownScope } },
          { type: 'lead', relatedId: { $in: ownLeadIds } },
        ],
      });
    } else {
      query.assignedTo = { $in: ownScope };
    }
  } else if (assignedTo && assignedTo !== 'all') {
    query.assignedTo = assignedTo;
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
    const [leadSearchFilter, clientSearchFilter, dealSearchFilter] = await Promise.all([
      user ? applyTenantScope({ isDeleted: { $ne: true }, $or: [{ name: rx }, { phone: rx }, { email: rx }, { company: rx }] }, user, 'lead') : { isDeleted: { $ne: true }, $or: [{ name: rx }, { phone: rx }, { email: rx }, { company: rx }] },
      user ? applyTenantScope({ $or: [{ name: rx }, { phone: rx }, { email: rx }, { company: rx }] }, user, 'client') : { $or: [{ name: rx }, { phone: rx }, { email: rx }, { company: rx }] },
      user ? applyTenantScope({ $or: [{ title: rx }, { name: rx }, { company: rx }] }, user, 'deal') : { $or: [{ title: rx }, { name: rx }, { company: rx }] },
    ]);
    const [matchedLeads, matchedClients, matchedDeals] = await Promise.all([
      Lead.find(leadSearchFilter).select('_id').limit(100).lean(),
      Client.find(clientSearchFilter).select('_id').limit(100).lean(),
      Deal.find(dealSearchFilter).select('_id').limit(100).lean(),
    ]);

    const matchedIds = [
      ...matchedLeads.map((d) => d._id),
      ...matchedClients.map((d) => d._id),
      ...matchedDeals.map((d) => d._id),
    ];

    const searchOr = [{ title: rx }, { description: rx }, { outcome: rx }];
    if (matchedIds.length > 0) searchOr.push({ relatedId: { $in: matchedIds } });
    andConditions.push({ $or: searchOr });
  }

  if (dateFrom || dateTo) {
    const { winStart, winEnd, schedStart, schedEnd } = getIstTimestampRange(dateFrom, dateTo);
    if (dateMode === 'completed') {
      query.status = 'completed';
      andConditions.push({
        $or: [
          { completedAt: { $gte: winStart, $lt: winEnd } },
          { completedAt: null, updatedAt: { $gte: winStart, $lt: winEnd } },
        ],
      });
    } else {
      andConditions.push({ scheduledDate: { $gte: schedStart, $lt: schedEnd } });
      if (status === 'overdue') {
        andConditions.push({ $or: [{ status: 'overdue' }, { status: 'pending', scheduledDate: { $lt: start } }] });
      } else if (status) {
        query.status = status;
      }
    }
  } else if (bucket === 'overdue' || status === 'overdue') {
    andConditions.push({
      $or: [
        { status: 'overdue' },
        { status: 'pending', scheduledDate: { $lt: start } },
      ],
    });
  } else if (bucket === 'today') {
    query.status = 'pending';
    query.scheduledDate = { $gte: start, $lt: next };
  } else if (bucket === 'upcoming') {
    query.status = 'pending';
    query.scheduledDate = { $gte: next };
  } else if (status === 'pending') {
    query.status = 'pending';
    query.scheduledDate = { $gte: start };
  } else if (status) {
    query.status = status;
  }

  if (andConditions.length > 0) {
    query.$and = andConditions;
  }

  return user && typeof applyTenantScope === 'function'
    ? applyTenantScope(query, user, 'followup')
    : query;
};

exports.getFollowUps = async (req, res) => {
  try {
    const { page = 1, limit = 10, status, type, search, bucket, relatedId, assignedTo, dateFrom, dateTo, dateMode } = req.query;
    if (!type || type === 'lead') {
      await syncMissingLeadFollowUps(req.user, relatedId || null);
    }
    const query = await buildFollowUpQuery(
      { status, type, search, bucket, assignedTo, relatedId, dateFrom, dateTo, dateMode },
      req.user
    );
    const currentPage = Math.max(1, Number(page));
    const pageLimit = Math.min(100, Math.max(1, Number(limit)));
    const [results, total] = await Promise.all([
      populateAssignee(
        FollowUp.find(query)
          .sort({ scheduledDate: 1, createdAt: -1 })
          .skip((currentPage - 1) * pageLimit)
          .limit(pageLimit)
      ).lean(),
      FollowUp.countDocuments(query),
    ]);

    const { start } = getIstDayRange();
    const withOverdueStatus = results.map((item) => (
      item.status === 'pending' && new Date(item.scheduledDate) < start
        ? { ...item, status: 'overdue' }
        : item
    ));

    const data = await hydrateFollowUps(withOverdueStatus);

    res.json({ success: true, data, total, page: currentPage, limit: pageLimit, pages: Math.ceil(total / pageLimit) });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getFollowUpsSummary = async (req, res) => {
  try {
    const { start, next } = getIstDayRange();
    if (!req.query.type || req.query.type === 'lead') {
      await syncMissingLeadFollowUps(req.user, null);
    }
    let baseQuery = {};
    if (req.query.type) baseQuery.type = req.query.type;

    if (req.user && !canManageSalesTeam(req.user)) {
      const ownScope = await getOwnEmployeeScope(req.user);
      const ownLeadIds = await getScopedEmployeeLeadIds(ownScope, req.user);
      if (ownLeadIds.length > 0) {
        baseQuery.$or = [
          { assignedTo: { $in: ownScope } },
          { type: 'lead', relatedId: { $in: ownLeadIds } },
        ];
      } else {
        baseQuery.assignedTo = { $in: ownScope };
      }
    } else if (req.query.assignedTo && req.query.assignedTo !== 'all') {
      baseQuery.assignedTo = mongoose.isValidObjectId(req.query.assignedTo)
        ? new mongoose.Types.ObjectId(req.query.assignedTo)
        : req.query.assignedTo;
    }

    if (req.user && typeof applyTenantScope === 'function') {
      baseQuery = await applyTenantScope(baseQuery, req.user, 'followup');
    }

    const withBase = (extra) => (baseQuery.$and
      ? { ...baseQuery, $and: [...baseQuery.$and, extra] }
      : Object.keys(baseQuery).length > 0 ? { $and: [baseQuery, extra] } : extra);

    const [total, pending, completed, overdue, dueToday, upcoming, owners, byEmployeeAgg] = await Promise.all([
      FollowUp.countDocuments(baseQuery),
      FollowUp.countDocuments(withBase({ status: 'pending', scheduledDate: { $gte: start } })),
      FollowUp.countDocuments(withBase({ status: 'completed' })),
      FollowUp.countDocuments(withBase({
        $or: [
          { status: 'overdue' },
          { status: 'pending', scheduledDate: { $lt: start } },
        ],
      })),
      FollowUp.countDocuments(withBase({ status: 'pending', scheduledDate: { $gte: start, $lt: next } })),
      FollowUp.countDocuments(withBase({ status: 'pending', scheduledDate: { $gte: next } })),
      FollowUp.distinct('assignedTo', withBase({ status: { $in: ['pending', 'overdue'] } })),
      FollowUp.aggregate([
        { $match: baseQuery },
        {
          $group: {
            _id: '$assignedTo',
            total: { $sum: 1 },
            pending: {
              $sum: {
                $cond: [
                  { $and: [{ $eq: ['$status', 'pending'] }, { $gte: ['$scheduledDate', start] }] },
                  1,
                  0,
                ],
              },
            },
            dueToday: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ['$status', 'pending'] },
                      { $gte: ['$scheduledDate', start] },
                      { $lt: ['$scheduledDate', next] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            overdue: {
              $sum: {
                $cond: [
                  {
                    $or: [
                      { $eq: ['$status', 'overdue'] },
                      { $and: [{ $eq: ['$status', 'pending'] }, { $lt: ['$scheduledDate', start] }] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            completed: {
              $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
            },
          },
        },
        { $sort: { overdue: -1, dueToday: -1, pending: -1, total: -1 } },
      ]),
    ]);

    const empIds = byEmployeeAgg.map((row) => row._id).filter(Boolean);
    const empFilter = empIds.length > 0 && req.user
      ? await applyTenantScope({ _id: { $in: empIds } }, req.user, 'employee')
      : { _id: { $in: empIds } };
    const employees = empIds.length > 0
      ? await Employee.find(empFilter)
          .select('user employeeId department designation')
          .populate('user', 'name email')
          .lean()
      : [];
    const empMap = new Map(employees.map((e) => [String(e._id), e]));

    const isManager = !req.user || canManageSalesTeam(req.user);
    const byEmployee = isManager
      ? byEmployeeAgg
          .filter((row) => row._id)
          .map((row) => {
            const emp = empMap.get(String(row._id));
            return {
              employeeId: String(row._id),
              name: emp?.user?.name || emp?.employeeId || 'Team Member',
              code: emp?.employeeId || '',
              department: emp?.department || '',
              total: row.total,
              pending: row.pending,
              dueToday: row.dueToday,
              overdue: row.overdue,
              completed: row.completed,
            };
          })
      : [];

    res.json({
      success: true,
      data: { total, pending, completed, overdue, dueToday, upcoming, owners: isManager ? owners.length : (total > 0 ? 1 : 0), byEmployee },
    });
  } catch (error) {
    sendError(res, error);
  }
};

const canAccessFollowUp = async (followUp, user) => {
  if (canManageSalesTeam(user)) return true;
  const ownIds = (await getOwnEmployeeScope(user)).map((id) => String(id));
  if (ownIds.includes(String(followUp.assignedTo?._id || followUp.assignedTo || ''))) return true;
  if (followUp.type === 'lead' && followUp.relatedId) {
    const lead = await Lead.findById(followUp.relatedId).select('assignedTo createdBy').lean();
    if (lead && (ownIds.includes(String(lead.assignedTo || '')) || String(lead.createdBy || '') === String(user?._id || ''))) {
      return true;
    }
  }
  return false;
};

exports.getFollowUp = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid follow-up id' });
    }
    const raw = await populateAssignee(
      FollowUp.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'followup'))
    ).lean();
    if (!raw) return res.status(404).json({ success: false, message: 'Follow-up not found' });
    if (!(await canAccessFollowUp(raw, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this follow-up' });
    }
    const [hydrated] = await hydrateFollowUps([raw]);
    res.json({ success: true, data: hydrated });
  } catch (error) {
    sendError(res, error);
  }
};

exports.getFollowUpAssignees = async (req, res) => {
  try {
    const query = { status: 'active', deletedAt: null };
    if (!canManageSalesTeam(req.user)) {
      const ownEmp = await Employee.findOne({ user: req.user._id, deletedAt: null })
        .select('user employeeId department designation')
        .populate('user', 'name email')
        .lean();
      return res.json({ success: true, data: ownEmp ? [ownEmp] : [] });
    }

    const scoped = typeof applyTenantScope === 'function'
      ? await applyTenantScope(query, req.user, 'employee').catch(() => query)
      : query;

    const employees = await Employee.find(scoped)
      .select('user employeeId department designation')
      .populate('user', 'name email')
      .sort({ employeeId: 1 })
      .limit(200)
      .lean();

    res.json({ success: true, data: employees });
  } catch (error) {
    sendError(res, error);
  }
};

exports.scheduleFollowUp = async (req, res) => {
  try {
    const { type, relatedId, title, description, scheduledDate, scheduledTime, typeOfFollowUp, assignedTo } = req.body;
    const parsedDate = parseFollowUpDate(scheduledDate);
    if (!parsedDate) {
      return res.status(400).json({ success: false, message: 'Scheduled date is required' });
    }

    const companyId = await getTenantCompanyId(req.user);
    let fallbackEmployeeId = assignedTo || null;
    let linkedLead = null;
    if (type === 'lead' && relatedId) {
      if (!mongoose.isValidObjectId(relatedId)) {
        return res.status(400).json({ success: false, message: 'Invalid lead id' });
      }
      linkedLead = await Lead.findOne(await applyTenantScope({ _id: relatedId, isDeleted: { $ne: true } }, req.user, 'lead'));
      if (!linkedLead) {
        return res.status(404).json({ success: false, message: 'Lead not found' });
      }
      if (!fallbackEmployeeId && linkedLead?.assignedTo) {
        fallbackEmployeeId = linkedLead.assignedTo;
      }
    }

    const assignee = await findEmployeeRecord(fallbackEmployeeId, req.user?._id);
    if (assignedTo && (!assignee || (companyId && assignee.company && String(assignee.company) !== String(companyId)))) {
      return res.status(400).json({ success: false, message: 'Assigned employee record not found' });
    }

    const cleanTime = String(scheduledTime || '').trim();
    const { start: dayStart, end: dayEnd } = getIstDayRange(parsedDate);
    let created = await FollowUp.findOne({
      type,
      relatedId,
      status: { $in: ['pending', 'overdue'] },
      scheduledDate: { $gte: dayStart, $lt: dayEnd },
      scheduledTime: cleanTime,
    });
    if (created) {
      if (description && String(description).trim()) created.description = String(description).trim();
      if (title && String(title).trim()) created.title = String(title).trim();
      if (assignee?._id) created.assignedTo = assignee._id;
      created.updatedAt = new Date();
      await created.save();
    } else {
      created = await FollowUp.create({
        company: linkedLead?.tenantCompany || companyId || null,
        type,
        relatedId,
        title: String(title || '').trim() || `Follow-up${linkedLead ? `: ${linkedLead.name}` : ''}`,
        description: String(description || '').trim(),
        scheduledDate: parsedDate,
        scheduledTime: cleanTime,
        typeOfFollowUp: typeOfFollowUp || 'call',
        assignedTo: assignee?._id || linkedLead?.assignedTo || null,
        createdBy: req.user?._id || null,
      });
    }

    if (linkedLead) {
      const remarkText = String(description || '').trim();
      if (remarkText) {
        await recordLeadRemarkAndFollowUp({
          lead: linkedLead,
          user: req.user,
          content: remarkText,
          remarkType: typeOfFollowUp === 'whatsapp' ? 'whatsapp' : typeOfFollowUp === 'call' ? 'call' : 'followup',
          nextFollowUpDate: parsedDate,
          nextFollowUpTime: String(scheduledTime || '').trim(),
          createFollowUpTask: false,
        });
      } else {
        linkedLead.followUpDate = parsedDate;
        linkedLead.followUpTime = String(scheduledTime || '').trim();
        linkedLead.lastActivityDate = new Date();
        linkedLead.updatedAt = new Date();
        await linkedLead.save();
      }
    }

    if (assignee?.user?._id && String(assignee.user._id) !== String(req.user?._id)) {
      Notification.create({
        user: assignee.user._id,
        title: '📅 New Follow-up Assigned',
        message: `${created.title} scheduled for ${parsedDate.toISOString().slice(0, 10)}${created.scheduledTime ? ` at ${created.scheduledTime}` : ''}.`,
        type: 'reminder',
        actionUrl: '/sales/followups',
      }).catch(() => {});
    }

    const populated = await populateAssignee(FollowUp.findById(created._id)).lean();
    const [hydrated] = await hydrateFollowUps([populated]);
    res.status(201).json({ success: true, data: hydrated });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateFollowUp = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid follow-up id' });
    }
    const followUp = await FollowUp.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'followup'));
    if (!followUp) return res.status(404).json({ success: false, message: 'Follow-up not found' });

    if (!(await canAccessFollowUp(followUp, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this follow-up' });
    }

    const companyId = await getTenantCompanyId(req.user);
    const wasCompleted = followUp.status === 'completed';
    const nextDate = req.body.nextFollowUp ? parseFollowUpDate(req.body.nextFollowUp) : null;
    const nextTime = String(req.body.nextFollowUpTime || '').trim();

    if (Object.prototype.hasOwnProperty.call(req.body, 'scheduledDate') && req.body.scheduledDate) {
      followUp.scheduledDate = parseFollowUpDate(req.body.scheduledDate);
    }

    if (Object.prototype.hasOwnProperty.call(req.body, 'assignedTo') && req.body.assignedTo) {
      const assignee = await findEmployeeRecord(req.body.assignedTo, req.user._id);
      if (!assignee || (companyId && assignee.company && String(assignee.company) !== String(companyId))) {
        return res.status(400).json({ success: false, message: 'Assigned employee not found' });
      }
      followUp.assignedTo = assignee._id;
    }

    const directFields = ['title', 'description', 'scheduledTime', 'typeOfFollowUp', 'status', 'outcome'];
    directFields.forEach((field) => {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) followUp[field] = req.body[field];
    });
    if (nextDate) {
      followUp.nextFollowUp = nextDate;
      followUp.nextFollowUpTime = nextTime;
    }

    if (req.body.status === 'completed' && !wasCompleted) followUp.completedAt = new Date();
    if (req.body.status && req.body.status !== 'completed') followUp.completedAt = null;
    followUp.updatedAt = new Date();
    await followUp.save();

    let nextTask = null;
    if (!wasCompleted && req.body.status === 'completed' && nextDate) {
      nextTask = await FollowUp.create({
        company: followUp.company || companyId || null,
        type: followUp.type,
        relatedId: followUp.relatedId,
        title: String(req.body.nextFollowUpTitle || '').trim() || `Follow-up: ${followUp.title.replace(/^Follow-up:\s*/i, '')}`,
        description: req.body.outcome ? `Next step after: ${req.body.outcome}` : followUp.description,
        scheduledDate: nextDate,
        scheduledTime: nextTime,
        typeOfFollowUp: req.body.nextTypeOfFollowUp || followUp.typeOfFollowUp,
        assignedTo: followUp.assignedTo,
        createdBy: req.user._id,
      });
    }

    if (followUp.type === 'lead' && followUp.relatedId) {
      const lead = await Lead.findById(followUp.relatedId);
      if (lead) {
        if (!wasCompleted && req.body.status === 'completed' && (req.body.outcome?.trim() || nextDate || req.body.leadStatus || req.body.leadTemperature)) {
          await recordLeadRemarkAndFollowUp({
            lead,
            user: req.user,
            content: req.body.outcome?.trim() || `Completed follow-up: ${followUp.title}`,
            remarkType: 'followup',
            outcome: 'completed',
            nextFollowUpDate: nextDate,
            nextFollowUpTime: nextTime,
            leadStatus: req.body.leadStatus || '',
            leadTemperature: req.body.leadTemperature || '',
            createFollowUpTask: false, // nextTask already created above if nextDate
          });
        }
        if (!nextDate) {
          await syncLeadNextFollowUpDate(lead._id);
        }
      }
    }

    const populated = await populateAssignee(FollowUp.findById(followUp._id)).lean();
    const [hydrated] = await hydrateFollowUps([populated]);
    res.json({ success: true, data: hydrated, nextFollowUp: nextTask });
  } catch (error) {
    sendError(res, error);
  }
};

exports.deleteFollowUp = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid follow-up id' });
    }
    const existing = await FollowUp.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'followup'));
    if (!existing) return res.status(404).json({ success: false, message: 'Follow-up not found' });

    if (!(await canAccessFollowUp(existing, req.user))) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this follow-up' });
    }

    await existing.deleteOne();
    if (existing.type === 'lead' && existing.relatedId) {
      await syncLeadNextFollowUpDate(existing.relatedId);
    }

    res.json({ success: true, message: 'Follow-up deleted' });
  } catch (error) {
    sendError(res, error);
  }
};

const escapeCsvCell = (val) => {
  let str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

exports.exportFollowUpsCsv = async (req, res) => {
  try {
    const { assertCsvExportAllowed } = require('../../utils/privacyMask');
    await assertCsvExportAllowed(req.user);
    const { status, type, search, bucket, relatedId, assignedTo, dateFrom, dateTo, dateMode } = req.query;
    const query = await buildFollowUpQuery(
      { status, type, search, bucket, assignedTo, relatedId, dateFrom, dateTo, dateMode },
      req.user
    );

    const results = await populateAssignee(
      FollowUp.find(query).sort({ scheduledDate: 1, createdAt: -1 }).limit(1000)
    ).lean();

    const { start } = getIstDayRange();
    const withOverdueStatus = results.map((item) => (
      item.status === 'pending' && new Date(item.scheduledDate) < start
        ? { ...item, status: 'overdue' }
        : item
    ));
    const hydrated = await hydrateFollowUps(withOverdueStatus);

    const headers = [
      'Client / Lead',
      'Phone',
      'Email',
      'Company',
      'Entity Type',
      'Lead Stage',
      'Follow-up Title',
      'Mode',
      'Scheduled Date',
      'Scheduled Time',
      'Status',
      'Assigned Employee',
      'Department',
      'Latest Client Remark',
      'Follow-up Outcome',
    ];

    const rows = hydrated.map((item) => {
      const rel = item.relatedId && typeof item.relatedId === 'object' ? item.relatedId : null;
      const clientName = rel?.name || rel?.title || 'Unlinked';
      const ownerName = item.assignedTo?.user?.name || item.assignedTo?.employeeId || 'Unassigned';
      const latestRemark = rel?.lastRemark?.content || item.description || '';
      return [
        clientName,
        rel?.phone || '',
        rel?.email || '',
        rel?.company || '',
        item.type || '',
        rel?.status || rel?.stage || '',
        item.title || '',
        item.typeOfFollowUp || '',
        item.scheduledDate ? new Date(item.scheduledDate).toISOString().slice(0, 10) : '',
        item.scheduledTime || '',
        item.status || '',
        ownerName,
        item.assignedTo?.department || '',
        latestRemark,
        item.outcome || '',
      ].map(escapeCsvCell).join(',');
    });

    const csvContent = [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
    const filename = `Followups_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csvContent);
  } catch (error) {
    sendError(res, error);
  }
};
