const mongoose = require('mongoose');
const Lead = require('../../models/Lead');
const FollowUp = require('../../models/FollowUp');
const Employee = require('../../models/Employee');
const Client = require('../../models/Client');
const Deal = require('../../models/Deal');
const { applyTenantScope, isTeamManagerOrAdmin, resolveOwnAssigneeIds } = require('../../utils/tenantHelper');
const { getIstDayRange, getIstTimestampRange } = require('../../utils/followUpSync');

const sendError = (res, error) => res.status(error.statusCode || 500).json({
  success: false,
  message: error.message || 'Unable to load daily sales activity',
});

const CHANNEL_LABELS = {
  call: 'Phone Call',
  whatsapp: 'WhatsApp',
  email: 'Email',
  meeting: 'Meeting',
  remark: 'Remark',
  followup: 'Follow-up Note',
  status_change: 'Status Update',
  followup_done: 'Follow-up Completed',
  followup_scheduled: 'Follow-up Scheduled',
  lead_created: 'New Lead Added',
};

const isCallActivity = (type) => ['call', 'whatsapp', 'meeting'].includes(type);

const matchesActivityCategory = (entryType, filterType) => {
  if (!filterType || filterType === 'all') return true;
  if (filterType === 'call') return isCallActivity(entryType);
  if (filterType === 'remark') return entryType === 'remark' || entryType === 'followup' || entryType === 'email';
  return entryType === filterType;
};

const escapeCsvCell = (val) => {
  let str = String(val ?? '').replace(/\r?\n/g, ' ').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const resolveEmployeeTargetScope = async (req, requestedEmployeeId) => {
  const isManager = isTeamManagerOrAdmin(req.user);
  const empFilter = await applyTenantScope(
    { status: 'active', deletedAt: null },
    req.user,
    'employee'
  );
  const allEmployees = await Employee.find(empFilter)
    .select('user employeeId department designation')
    .populate('user', 'name email avatar')
    .sort({ employeeId: 1 })
    .lean();

  const salesEmployees = allEmployees.filter(
    (e) => /sales/i.test(e.department || '') || String(e.user?._id || '') === String(req.user?._id || '')
  );
  const roster = salesEmployees.length > 0 ? salesEmployees : allEmployees;

  const empById = new Map();
  const empByUserId = new Map();
  for (const emp of allEmployees) {
    empById.set(String(emp._id), emp);
    if (emp.user?._id) empByUserId.set(String(emp.user._id), emp);
  }

  if (!isManager) {
    const { ownUserId, ownEmpId } = await resolveOwnAssigneeIds(req.user);
    const selfEmp = (ownEmpId && empById.get(String(ownEmpId))) || (ownUserId && empByUserId.get(String(ownUserId))) || null;
    const selfRoster = selfEmp ? [selfEmp] : [{
      _id: ownEmpId || req.user._id,
      user: { _id: req.user._id, name: req.user.name, email: req.user.email },
      employeeId: req.user.employeeId || '',
      department: req.user.department || 'Sales',
      designation: 'Sales Executive',
    }];
    return {
      isManager: false,
      roster: selfRoster,
      targetEmp: selfEmp,
      targetUserIds: ownUserId ? [ownUserId] : [req.user._id],
      targetEmpIds: ownEmpId ? [ownEmpId] : [],
      empById,
      empByUserId,
    };
  }

  let targetEmp = null;
  if (requestedEmployeeId && requestedEmployeeId !== 'all') {
    if (mongoose.isValidObjectId(requestedEmployeeId)) {
      targetEmp = empById.get(String(requestedEmployeeId)) || empByUserId.get(String(requestedEmployeeId)) || null;
    } else {
      targetEmp = allEmployees.find((e) => e.employeeId === requestedEmployeeId) || null;
    }
    if (!targetEmp) {
      const err = new Error('Selected sales employee not found');
      err.statusCode = 404;
      throw err;
    }
  }

  return {
    isManager: true,
    roster,
    targetEmp,
    targetUserIds: targetEmp?.user?._id ? [targetEmp.user._id] : [],
    targetEmpIds: targetEmp?._id ? [targetEmp._id] : [],
    empById,
    empByUserId,
  };
};

const computeDailySalesActivity = async (req) => {
  const {
    date,
    dateFrom: rawDateFrom,
    dateTo: rawDateTo,
    employeeId = '',
    activityType = 'all',
    search = '',
  } = req.query || {};

  const { dateFrom, dateTo, winStart, winEnd, schedStart, schedEnd } = getIstTimestampRange(
    rawDateFrom || date,
    rawDateTo || rawDateFrom || date
  );
  const { start: istTodayStart } = getIstDayRange();

  const scope = await resolveEmployeeTargetScope(req, employeeId);
  const { isManager, roster, targetEmp, targetUserIds, targetEmpIds, empById, empByUserId } = scope;

  const winRange = { $gte: winStart, $lt: winEnd };

  // Build lead access scope when non-manager or when filtered to specific employee
  const baseLeadFilter = { isDeleted: { $ne: true } };
  if (!isManager || targetEmp) {
    const scopeIds = [...targetEmpIds, ...targetUserIds].filter(Boolean);
    baseLeadFilter.$or = [
      { assignedTo: { $in: scopeIds } },
      { createdBy: { $in: targetUserIds } },
      { 'notes.addedBy': { $in: targetUserIds } },
      { 'communicationHistory.addedBy': { $in: targetUserIds } },
    ];
  }

  const activeLeadsFilter = {
    ...baseLeadFilter,
    $and: [
      ...(baseLeadFilter.$and || []),
      {
        $or: [
          { 'notes.addedAt': winRange },
          { 'communicationHistory.date': winRange },
          { createdAt: winRange },
          { lastActivityDate: winRange },
        ],
      },
    ],
  };

  const baseFuFilter = {};
  if (!isManager || targetEmp) {
    const fuIds = [...targetEmpIds, ...targetUserIds].filter(Boolean);
    baseFuFilter.$or = [
      { assignedTo: { $in: fuIds } },
      { createdBy: { $in: targetUserIds } },
    ];
  }

  const followUpsActivityFilter = {
    ...baseFuFilter,
    $and: [
      ...(baseFuFilter.$and || []),
      {
        $or: [
          { status: 'completed', completedAt: winRange },
          { status: 'completed', completedAt: null, updatedAt: winRange },
          { scheduledDate: { $gte: schedStart, $lt: schedEnd } },
          { createdAt: winRange },
        ],
      },
    ],
  };

  const overdueFuFilter = {
    ...baseFuFilter,
    $and: [
      ...(baseFuFilter.$and || []),
      {
        $or: [
          { status: 'overdue' },
          { status: 'pending', scheduledDate: { $lt: istTodayStart } },
        ],
      },
    ],
  };

  const [scopedLeadQuery, scopedFuQuery, scopedOverdueQuery] = await Promise.all([
    applyTenantScope(activeLeadsFilter, req.user, 'lead'),
    applyTenantScope(followUpsActivityFilter, req.user, 'followup'),
    applyTenantScope(overdueFuFilter, req.user, 'followup'),
  ]);

  const [leads, followUps, overdueFollowUps] = await Promise.all([
    Lead.find(scopedLeadQuery)
      .select('name phone email company status leadTemperature value followUpDate followUpTime assignedTo createdBy createdAt lastActivityDate notes communicationHistory')
      .populate({
        path: 'assignedTo',
        select: 'user employeeId department designation',
        populate: { path: 'user', select: 'name email' },
      })
      .populate('createdBy', 'name email')
      .populate('notes.addedBy', 'name email')
      .populate('communicationHistory.addedBy', 'name email')
      .sort({ lastActivityDate: -1, updatedAt: -1 })
      .limit(1000)
      .lean(),
    FollowUp.find(scopedFuQuery)
      .select('type relatedId title description typeOfFollowUp status outcome scheduledDate scheduledTime completedAt assignedTo createdBy createdAt updatedAt')
      .populate({
        path: 'assignedTo',
        select: 'user employeeId department designation',
        populate: { path: 'user', select: 'name email' },
      })
      .populate('createdBy', 'name email')
      .limit(1000)
      .lean(),
    FollowUp.find(scopedOverdueQuery)
      .select('assignedTo createdBy')
      .lean(),
  ]);

  // Hydrate follow-up linked leads/clients/deals that aren't already in leads[]
  const leadMap = new Map(leads.map((l) => [String(l._id), l]));
  const missingLeadIds = [];
  const clientIds = [];
  const dealIds = [];
  for (const fu of followUps) {
    const relId = fu.relatedId ? String(fu.relatedId) : '';
    if (!relId) continue;
    if (fu.type === 'lead' && !leadMap.has(relId)) missingLeadIds.push(fu.relatedId);
    else if (fu.type === 'client') clientIds.push(fu.relatedId);
    else if (fu.type === 'deal') dealIds.push(fu.relatedId);
  }

  const [extraLeads, clients, deals] = await Promise.all([
    missingLeadIds.length ? Lead.find({ _id: { $in: missingLeadIds } }).select('name phone company status leadTemperature').lean() : [],
    clientIds.length ? Client.find({ _id: { $in: clientIds } }).select('name phone company status').lean() : [],
    dealIds.length ? Deal.find({ _id: { $in: dealIds } }).select('title name company stage').lean() : [],
  ]);

  for (const l of extraLeads) leadMap.set(String(l._id), l);
  const clientMap = new Map(clients.map((c) => [String(c._id), c]));
  const dealMap = new Map(deals.map((d) => [String(d._id), d]));

  // Prepare per-employee scorecard map
  const statsMap = new Map();
  const ensureStatBucket = (empDoc, fallbackUser = null) => {
    const empKey = empDoc?._id ? String(empDoc._id) : (fallbackUser?._id ? `user:${fallbackUser._id}` : 'unassigned');
    if (!statsMap.has(empKey)) {
      statsMap.set(empKey, {
        employeeId: empDoc?._id ? String(empDoc._id) : '',
        userId: empDoc?.user?._id ? String(empDoc.user._id) : (fallbackUser?._id ? String(fallbackUser._id) : ''),
        name: empDoc?.user?.name || fallbackUser?.name || empDoc?.employeeId || fallbackUser?.email || 'Team Member',
        code: empDoc?.employeeId || '',
        department: empDoc?.department || 'Sales',
        designation: empDoc?.designation || 'Sales Executive',
        leadsTouchedSet: new Set(),
        qualifiedOrConvertedSet: new Set(),
        remarksLogged: 0,
        callsLogged: 0,
        followUpsCompleted: 0,
        followUpsDue: 0,
        followUpsOverdue: 0,
        leadsCreated: 0,
        lastActiveAt: null,
      });
    }
    return statsMap.get(empKey);
  };

  for (const emp of roster) {
    ensureStatBucket(emp, emp.user);
  }

  const resolveActor = (actorUser, fallbackEmp = null) => {
    const uid = actorUser?._id ? String(actorUser._id) : (actorUser ? String(actorUser) : '');
    const empFromUser = uid ? empByUserId.get(uid) : null;
    const empDoc = empFromUser || (fallbackEmp?._id ? empById.get(String(fallbackEmp._id)) || fallbackEmp : null);
    return {
      empDoc,
      uid,
      name: empDoc?.user?.name || actorUser?.name || empDoc?.employeeId || 'Team Member',
      userId: empDoc?.user?._id ? String(empDoc.user._id) : uid,
      employeeId: empDoc?._id ? String(empDoc._id) : '',
    };
  };

  const matchesTargetActor = (actor) => {
    if (!targetEmp) return true;
    const targetEId = String(targetEmp._id);
    const targetUId = targetEmp.user?._id ? String(targetEmp.user._id) : '';
    return actor.employeeId === targetEId || (targetUId && actor.userId === targetUId);
  };

  const inTimestampWindow = (dt) => {
    if (!dt) return false;
    const ms = new Date(dt).getTime();
    return ms >= winStart.getTime() && ms < winEnd.getTime();
  };

  const inScheduledWindow = (dt) => {
    if (!dt) return false;
    const ms = new Date(dt).getTime();
    return ms >= schedStart.getTime() && ms < schedEnd.getTime();
  };

  const bumpLastActive = (bucket, ts) => {
    if (!ts) return;
    const d = new Date(ts);
    if (!bucket.lastActiveAt || d > new Date(bucket.lastActiveAt)) {
      bucket.lastActiveAt = d.toISOString();
    }
  };

  // Count overdue follow-ups per employee
  for (const fu of overdueFollowUps) {
    const actor = resolveActor(fu.createdBy, fu.assignedTo ? (empById.get(String(fu.assignedTo)) || { _id: fu.assignedTo }) : null);
    if (!matchesTargetActor(actor)) continue;
    const bucket = ensureStatBucket(actor.empDoc, fu.assignedTo ? null : { _id: actor.uid, name: actor.name });
    bucket.followUpsOverdue += 1;
  }

  const rawTimeline = [];

  // Process Leads: notes, communicationHistory, createdAt
  for (const lead of leads) {
    const leadIdStr = String(lead._id);
    const noteDedupeKeys = new Set();

    if (Array.isArray(lead.notes)) {
      for (const note of lead.notes) {
        if (!inTimestampWindow(note.addedAt)) continue;
        const actor = resolveActor(note.addedBy, lead.assignedTo);
        if (!isManager) {
          const ownUIds = targetUserIds.map(String);
          if (actor.userId && !ownUIds.includes(actor.userId)) continue;
        }
        if (!matchesTargetActor(actor)) continue;

        const bucket = ensureStatBucket(actor.empDoc, note.addedBy);
        const type = note.remarkType || 'remark';
        bucket.leadsTouchedSet.add(leadIdStr);
        bucket.remarksLogged += 1;
        if (isCallActivity(type)) bucket.callsLogged += 1;
        if (['qualified', 'converted'].includes(note.statusSnapshot || lead.status)) {
          bucket.qualifiedOrConvertedSet.add(leadIdStr);
        }
        bumpLastActive(bucket, note.addedAt);

        const tsBucket = Math.floor(new Date(note.addedAt).getTime() / 5000);
        noteDedupeKeys.add(`${leadIdStr}:${actor.userId}:${tsBucket}`);

        rawTimeline.push({
          id: `note-${leadIdStr}-${note._id || note.addedAt}`,
          timestamp: note.addedAt,
          activityType: type,
          channelLabel: CHANNEL_LABELS[type] || 'Remark',
          actorName: note.addedByEmployeeName || actor.name,
          actorUserId: actor.userId,
          actorEmployeeId: actor.employeeId,
          leadId: leadIdStr,
          leadName: lead.name,
          leadPhone: lead.phone || '',
          leadCompany: lead.company || '',
          leadStatus: note.statusSnapshot || lead.status || 'new',
          leadTemperature: note.temperatureSnapshot || lead.leadTemperature || 'cold',
          entityType: 'lead',
          entityUrl: `/sales/leads/${leadIdStr}`,
          outcome: note.outcome || '',
          content: note.content || '',
          nextFollowUpDate: note.nextFollowUpDate || null,
          nextFollowUpTime: note.nextFollowUpTime || '',
        });
      }
    }

    if (Array.isArray(lead.communicationHistory)) {
      for (const comm of lead.communicationHistory) {
        if (!inTimestampWindow(comm.date)) continue;
        const actor = resolveActor(comm.addedBy, lead.assignedTo);
        if (!isManager) {
          const ownUIds = targetUserIds.map(String);
          if (actor.userId && !ownUIds.includes(actor.userId)) continue;
        }
        if (!matchesTargetActor(actor)) continue;

        const tsBucket = Math.floor(new Date(comm.date).getTime() / 5000);
        if (noteDedupeKeys.has(`${leadIdStr}:${actor.userId}:${tsBucket}`)) continue;

        const bucket = ensureStatBucket(actor.empDoc, comm.addedBy);
        const mappedType = comm.type === 'note' ? 'remark' : (comm.type || 'call');
        bucket.leadsTouchedSet.add(leadIdStr);
        if (isCallActivity(mappedType)) bucket.callsLogged += 1;
        bumpLastActive(bucket, comm.date);

        rawTimeline.push({
          id: `comm-${leadIdStr}-${comm._id || comm.date}`,
          timestamp: comm.date,
          activityType: mappedType,
          channelLabel: CHANNEL_LABELS[mappedType] || 'Communication',
          actorName: actor.name,
          actorUserId: actor.userId,
          actorEmployeeId: actor.employeeId,
          leadId: leadIdStr,
          leadName: lead.name,
          leadPhone: lead.phone || '',
          leadCompany: lead.company || '',
          leadStatus: lead.status || 'new',
          leadTemperature: lead.leadTemperature || 'cold',
          entityType: 'lead',
          entityUrl: `/sales/leads/${leadIdStr}`,
          outcome: comm.outcome || '',
          content: comm.notes || comm.description || (comm.outcome ? `Call outcome: ${comm.outcome}` : 'Logged communication'),
          nextFollowUpDate: null,
          nextFollowUpTime: '',
        });
      }
    }

    if (inTimestampWindow(lead.createdAt)) {
      const creatorActor = resolveActor(lead.createdBy, lead.assignedTo);
      const ownerActor = resolveActor(lead.assignedTo?.user || lead.createdBy, lead.assignedTo);
      const actor = ownerActor.employeeId ? ownerActor : creatorActor;
      if (matchesTargetActor(actor)) {
        const bucket = ensureStatBucket(actor.empDoc, lead.createdBy);
        bucket.leadsCreated += 1;
        bumpLastActive(bucket, lead.createdAt);

        rawTimeline.push({
          id: `created-${leadIdStr}`,
          timestamp: lead.createdAt,
          activityType: 'lead_created',
          channelLabel: CHANNEL_LABELS.lead_created,
          actorName: creatorActor.name,
          actorUserId: actor.userId,
          actorEmployeeId: actor.employeeId,
          leadId: leadIdStr,
          leadName: lead.name,
          leadPhone: lead.phone || '',
          leadCompany: lead.company || '',
          leadStatus: lead.status || 'new',
          leadTemperature: lead.leadTemperature || 'cold',
          entityType: 'lead',
          entityUrl: `/sales/leads/${leadIdStr}`,
          outcome: lead.source || '',
          content: `Lead created / imported${lead.source ? ` via ${lead.source}` : ''}`,
          nextFollowUpDate: lead.followUpDate || null,
          nextFollowUpTime: lead.followUpTime || '',
        });
      }
    }
  }

  // Process FollowUps completed or scheduled on selected date
  for (const fu of followUps) {
    const assigneeActor = resolveActor(fu.assignedTo?.user || fu.createdBy, fu.assignedTo);
    if (!matchesTargetActor(assigneeActor)) continue;
    const bucket = ensureStatBucket(assigneeActor.empDoc, fu.createdBy);

    const relIdStr = fu.relatedId ? String(fu.relatedId) : '';
    const relLead = fu.type === 'lead' ? leadMap.get(relIdStr) : null;
    const relClient = fu.type === 'client' ? clientMap.get(relIdStr) : null;
    const relDeal = fu.type === 'deal' ? dealMap.get(relIdStr) : null;
    const relName = relLead?.name || relClient?.name || relDeal?.title || relDeal?.name || fu.title;
    const relPhone = relLead?.phone || relClient?.phone || '';
    const relCompany = relLead?.company || relClient?.company || relDeal?.company || '';
    const entityUrl = relIdStr
      ? (fu.type === 'lead' ? `/sales/leads/${relIdStr}` : fu.type === 'client' ? `/sales/clients/${relIdStr}` : `/sales/deals/${relIdStr}`)
      : '/sales/followups';

    const doneTimestamp = fu.completedAt || (fu.status === 'completed' ? fu.updatedAt : null);
    if (fu.status === 'completed' && inTimestampWindow(doneTimestamp)) {
      bucket.followUpsCompleted += 1;
      if (relIdStr && fu.type === 'lead') bucket.leadsTouchedSet.add(relIdStr);
      bumpLastActive(bucket, doneTimestamp);

      rawTimeline.push({
        id: `fu-done-${fu._id}`,
        timestamp: doneTimestamp,
        activityType: 'followup_done',
        channelLabel: CHANNEL_LABELS.followup_done,
        actorName: assigneeActor.name,
        actorUserId: assigneeActor.userId,
        actorEmployeeId: assigneeActor.employeeId,
        leadId: relIdStr,
        leadName: relName,
        leadPhone: relPhone,
        leadCompany: relCompany,
        leadStatus: relLead?.status || 'completed',
        leadTemperature: relLead?.leadTemperature || 'warm',
        entityType: fu.type || 'lead',
        entityUrl,
        outcome: fu.outcome || 'completed',
        content: fu.outcome || fu.description || fu.title,
        nextFollowUpDate: null,
        nextFollowUpTime: '',
      });
    } else if (fu.status !== 'completed' && fu.status !== 'cancelled' && inScheduledWindow(fu.scheduledDate)) {
      bucket.followUpsDue += 1;
    }

    if (inTimestampWindow(fu.createdAt) && fu.status !== 'completed') {
      rawTimeline.push({
        id: `fu-sched-${fu._id}`,
        timestamp: fu.createdAt,
        activityType: 'followup_scheduled',
        channelLabel: CHANNEL_LABELS.followup_scheduled,
        actorName: resolveActor(fu.createdBy, fu.assignedTo).name,
        actorUserId: assigneeActor.userId,
        actorEmployeeId: assigneeActor.employeeId,
        leadId: relIdStr,
        leadName: relName,
        leadPhone: relPhone,
        leadCompany: relCompany,
        leadStatus: relLead?.status || fu.status,
        leadTemperature: relLead?.leadTemperature || 'warm',
        entityType: fu.type || 'lead',
        entityUrl,
        outcome: fu.typeOfFollowUp || 'call',
        content: fu.description || fu.title,
        nextFollowUpDate: fu.scheduledDate,
        nextFollowUpTime: fu.scheduledTime || '',
      });
    }
  }

  // Finalize employee summary list
  const employeesSummary = Array.from(statsMap.values())
    .map((b) => ({
      employeeId: b.employeeId,
      userId: b.userId,
      name: b.name,
      code: b.code,
      department: b.department,
      designation: b.designation,
      leadsTouched: b.leadsTouchedSet.size,
      remarksLogged: b.remarksLogged,
      callsLogged: b.callsLogged,
      followUpsCompleted: b.followUpsCompleted,
      followUpsDue: b.followUpsDue,
      followUpsOverdue: b.followUpsOverdue,
      qualifiedOrConverted: b.qualifiedOrConvertedSet.size,
      leadsCreated: b.leadsCreated,
      lastActiveAt: b.lastActiveAt,
    }))
    .filter((b) => b.employeeId || b.leadsTouched > 0 || b.remarksLogged > 0 || b.followUpsCompleted > 0 || b.leadsCreated > 0)
    .sort((a, b) => (
      (b.leadsTouched - a.leadsTouched) ||
      (b.remarksLogged - a.remarksLogged) ||
      (b.followUpsCompleted - a.followUpsCompleted) ||
      a.name.localeCompare(b.name)
    ));

  // Filter timeline: default All Activity hides bulk lead_created unless specifically chosen or mixed with <= 20 created entries
  const q = String(search || '').trim().toLowerCase();
  const filteredTimeline = rawTimeline
    .filter((item) => {
      if (activityType === 'all' && item.activityType === 'lead_created') {
        return false;
      }
      if (!matchesActivityCategory(item.activityType, activityType)) {
        return false;
      }
      if (q) {
        const hay = `${item.leadName} ${item.leadPhone} ${item.leadCompany} ${item.content} ${item.outcome} ${item.actorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const totalTouchedSet = new Set();
  const totalQualifiedSet = new Set();
  for (const b of statsMap.values()) {
    b.leadsTouchedSet.forEach((id) => totalTouchedSet.add(id));
    b.qualifiedOrConvertedSet.forEach((id) => totalQualifiedSet.add(id));
  }

  const summary = {
    dateFrom,
    dateTo,
    isPersonalView: !isManager,
    activeReps: employeesSummary.filter((e) => e.leadsTouched > 0 || e.remarksLogged > 0 || e.followUpsCompleted > 0 || e.leadsCreated > 0).length,
    totalReps: employeesSummary.length,
    leadsTouched: totalTouchedSet.size,
    remarksLogged: employeesSummary.reduce((sum, e) => sum + e.remarksLogged, 0),
    callsLogged: employeesSummary.reduce((sum, e) => sum + e.callsLogged, 0),
    followUpsCompleted: employeesSummary.reduce((sum, e) => sum + e.followUpsCompleted, 0),
    followUpsDue: employeesSummary.reduce((sum, e) => sum + e.followUpsDue, 0),
    followUpsOverdue: employeesSummary.reduce((sum, e) => sum + e.followUpsOverdue, 0),
    qualifiedOrConverted: totalQualifiedSet.size,
    leadsCreated: employeesSummary.reduce((sum, e) => sum + e.leadsCreated, 0),
  };

  return {
    summary,
    employeesSummary,
    timeline: filteredTimeline.slice(0, 300),
    totalTimeline: filteredTimeline.length,
  };
};

exports.getDailySalesActivity = async (req, res) => {
  try {
    const data = await computeDailySalesActivity(req);
    res.json({ success: true, data });
  } catch (error) {
    sendError(res, error);
  }
};

exports.exportDailySalesActivityCsv = async (req, res) => {
  try {
    const { summary, timeline } = await computeDailySalesActivity(req);
    const headers = ['Time (IST)', 'Salesperson', 'Activity Type', 'Lead / Client', 'Phone', 'Company', 'Lead Status', 'Outcome', 'Remark / Details', 'Next Follow-up'];
    const lines = [headers.map(escapeCsvCell).join(',')];

    for (const item of timeline) {
      const istTime = item.timestamp
        ? new Date(new Date(item.timestamp).getTime() + 5.5 * 3600000).toISOString().replace('T', ' ').slice(0, 16)
        : '';
      const nextFu = item.nextFollowUpDate
        ? `${new Date(item.nextFollowUpDate).toISOString().slice(0, 10)}${item.nextFollowUpTime ? ` ${item.nextFollowUpTime}` : ''}`
        : '';
      lines.push([
        istTime,
        item.actorName,
        item.channelLabel,
        item.leadName,
        item.leadPhone,
        item.leadCompany,
        item.leadStatus,
        item.outcome,
        item.content,
        nextFu,
      ].map(escapeCsvCell).join(','));
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Daily_Sales_Activity_${summary.dateFrom}_to_${summary.dateTo}.csv"`
    );
    res.status(200).send(lines.join('\r\n'));
  } catch (error) {
    sendError(res, error);
  }
};
