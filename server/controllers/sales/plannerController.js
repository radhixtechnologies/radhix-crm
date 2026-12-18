const Deal = require('../../models/Deal');
const Lead = require('../../models/Lead');
const { applyTenantScope, resolveOwnAssigneeIds } = require('../../utils/tenantHelper');
const { getIstDayRange } = require('../../utils/followUpSync');
const { asyncHandler } = require('../../utils/asyncHandler');

const openStages = ['new-deal', 'proposal', 'quotation', 'negotiation'];
const minimumOutcomes = 10;

function forecastPipeline(scope, start, end) {
  const dated = { $gte: start, $lt: end };
  return [
    { $match: { $and: [scope, { stage: { $in: openStages }, status: { $nin: ['won', 'lost'] } }] } },
    { $project: {
      title: 1, stage: 1, expectedCloseDate: 1,
      currency: { $ifNull: ['$currency', 'INR'] },
      value: { $ifNull: ['$value', 0] },
      probability: { $min: [100, { $max: [0, { $ifNull: ['$probability', 0] }] }] },
    } },
    { $set: { weighted: { $divide: [{ $multiply: ['$value', '$probability'] }, 100] } } },
    { $facet: {
      forecast: [
        { $match: { expectedCloseDate: dated } },
        { $group: { _id: '$currency', count: { $sum: 1 }, gross: { $sum: '$value' }, weighted: { $sum: '$weighted' } } },
        { $sort: { _id: 1 } },
      ],
      closing: [
        { $match: { expectedCloseDate: dated } },
        { $sort: { expectedCloseDate: 1, probability: -1, _id: 1 } },
        { $limit: 10 },
      ],
      overdue: [{ $match: { expectedCloseDate: { $lt: start } } }, { $count: 'count' }],
      undated: [{ $match: { expectedCloseDate: null } }, { $count: 'count' }],
    } },
  ];
}

function priorityPipeline(scope, start, next, rates) {
  const branches = rates.map(rate => ({
    case: { $eq: ['$source', { $literal: rate._id }] },
    then: { $literal: { wins: rate.wins, count: rate.count, conversion: rate.conversion } },
  }));
  return [
    { $match: { $and: [scope, { status: { $in: ['new', 'contacted', 'qualified'] } }] } },
    { $project: {
      name: 1, email: 1, phone: 1, status: 1, source: 1, assignedTo: 1, followUpDate: 1, createdAt: 1,
      qualification: { $ifNull: ['$qualificationScore', 0] },
      history: branches.length ? { $switch: { branches, default: null } } : { $literal: null },
      urgency: { $switch: {
        branches: [
          { case: { $eq: [{ $ifNull: ['$followUpDate', null] }, null] }, then: 10 },
          { case: { $lt: ['$followUpDate', start] }, then: 40 },
          { case: { $lt: ['$followUpDate', next] }, then: 30 },
        ],
        default: 0,
      } },
    } },
    { $set: {
      score: { $round: [{ $add: [
        '$urgency',
        { $cond: ['$history',
          { $add: [{ $multiply: ['$qualification', 0.45] }, { $multiply: [15, '$history.conversion'] }] },
          { $multiply: ['$qualification', 0.6] },
        ] },
      ] }, 0] },
    } },
    { $sort: { score: -1, urgency: -1, followUpDate: 1, createdAt: 1, _id: 1 } },
    { $limit: 10 },
  ];
}

async function buildPlan(user, days, now = new Date()) {
  const { start, next, todayStr } = getIstDayRange(now);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + days);
  const role = user.role?.slug || user.role || '';
  const manager = /^(super_admin|admin)$|_(admin|manager)$/.test(role);
  const leadFilter = { isDeleted: { $ne: true }, isInstituteInquiry: { $ne: true } };
  const dealFilter = { isDeleted: { $ne: true } };
  if (!manager) {
    const { assigneeIds, ownUserId } = await resolveOwnAssigneeIds(user);
    if (!ownUserId) throw new Error('No sales identity');
    leadFilter.$or = [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }];
    dealFilter.$or = [{ assignedTo: ownUserId }, { createdBy: ownUserId }];
  }
  const [leadScope, dealScope] = await Promise.all([
    applyTenantScope(leadFilter, user, 'lead'),
    applyTenantScope(dealFilter, user, 'deal'),
  ]);
  const [deals, rates, activity, outcomes] = await Promise.all([
    Deal.aggregate(forecastPipeline(dealScope, start, end)),
    Lead.aggregate([
      { $match: { $and: [leadScope, { status: { $in: ['converted', 'lost'] }, source: { $type: 'string', $ne: '' } }] } },
      { $group: { _id: '$source', count: { $sum: 1 }, wins: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } } } },
      { $match: { count: { $gte: minimumOutcomes } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 100 },
    ]),
    Lead.aggregate([
      { $match: { $and: [leadScope, { status: { $in: ['new', 'contacted', 'qualified'] } }] } },
      { $group: {
        _id: null, active: { $sum: 1 },
        overdue: { $sum: { $cond: [{ $and: [{ $ne: [{ $ifNull: ['$followUpDate', null] }, null] }, { $lt: ['$followUpDate', start] }] }, 1, 0] } },
        today: { $sum: { $cond: [{ $and: [{ $gte: ['$followUpDate', start] }, { $lt: ['$followUpDate', next] }] }, 1, 0] } },
        unscheduled: { $sum: { $cond: [{ $eq: [{ $ifNull: ['$followUpDate', null] }, null] }, 1, 0] } },
      } },
    ]),
    Lead.aggregate([
      { $match: { $and: [leadScope, { status: { $in: ['converted', 'lost'] } }] } },
      { $group: { _id: null, count: { $sum: 1 }, wins: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } } } },
    ]),
  ]);
  const result = deals[0];
  const { wins = 0, count = 0 } = outcomes[0] || {};
  // Beta-binomial smoothing with ten prior observations at the visible baseline.
  const baseline = (wins + 1) / (count + 2);
  const sources = count < 30 ? [] : rates.map(({ _id, wins, count }) => ({
    source: _id, wins, count, estimate: Math.round(100 * (wins + 10 * baseline) / (count + 10)),
  })).sort((a, b) => b.estimate - a.estimate || b.count - a.count);
  const scores = new Map(sources.map(item => [item.source, item.estimate]));
  const ranked = rates.map(rate => ({ ...rate, conversion: scores.has(rate._id) ? scores.get(rate._id) / 100 : rate.wins / rate.count }));
  const leads = await Lead.aggregate(priorityPipeline(leadScope, start, next, ranked));
  for (const row of leads) {
    row.estimate = scores.get(row.source) ?? null;
    row.action = row.urgency === 40 ? 'Review missed follow-up'
      : row.urgency === 30 ? 'Complete the scheduled follow-up'
      : row.urgency === 0 ? 'Prepare for scheduled contact'
      : row.status === 'qualified' ? 'Arrange a proposal discussion'
      : row.status === 'new' ? 'Schedule first contact' : 'Confirm next steps';
  }
  return {
    start: todayStr, endExclusive: end.toISOString().slice(0, 10), days,
    assistantEnabled: Boolean(require('../../services/salesAssistant').provider(process.env)),
    personal: !manager, minimumOutcomes, leads,
    insights: {
      workload: activity[0] || { active: 0, overdue: 0, today: 0, unscheduled: 0 },
      wins, count, sources: sources.slice(0, 5),
    },
    forecast: result.forecast, closing: result.closing,
    overdue: result.overdue[0]?.count || 0, undated: result.undated[0]?.count || 0,
  };
}

exports.buildPlan = buildPlan;
exports.getSalesPlan = asyncHandler(async (req, res) => {
  const days = Number(req.query.days ?? 30);
  if (![7, 30, 90].includes(days)) {
    return res.status(400).json({ success: false, message: 'Choose 7, 30 or 90 days.' });
  }
  res.json({ success: true, data: await buildPlan(req.user, days) });
});
