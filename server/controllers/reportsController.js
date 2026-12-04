const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Campaign = require('../models/Campaign');
const Employee = require('../models/Employee');
const User = require('../models/User');
const { hasModulePermission } = require('../middlewares/auth');
const {
  applyTenantScope,
  isTeamManagerOrAdmin,
  intersectQuery,
  resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const getDateRange = (query) => {
  const range = {};
  if (query.startDate) range.$gte = new Date(query.startDate);
  if (query.endDate) {
    const endDate = new Date(query.endDate);
    endDate.setHours(23, 59, 59, 999);
    range.$lte = endDate;
  }
  return Object.keys(range).length ? range : null;
};

exports.getLeadConversionReport = async (req, res) => {
  try {
    const dateRange = getDateRange(req.query);
    let baseMatch = { isDeleted: { $ne: true } };
    if (dateRange) baseMatch.createdAt = dateRange;

    if (!isTeamManagerOrAdmin(req.user)) {
      const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
      const ownerCond = ownUserId
        ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
        : { assignedTo: { $in: assigneeIds } };
      baseMatch = intersectQuery(baseMatch, ownerCond);
    }

    const match = await applyTenantScope(baseMatch, req.user, 'lead');
    const grouped = await Lead.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $ifNull: ['$source', 'unknown'] },
          totalCount: { $sum: 1 },
          convertedCount: { $sum: { $cond: [{ $eq: ['$status', 'converted'] }, 1, 0] } },
        },
      },
      { $sort: { totalCount: -1 } },
    ]);
    const data = grouped.map((source) => ({
      ...source,
      conversionRate: source.totalCount ? (source.convertedCount / source.totalCount) * 100 : 0,
    }));
    const total = data.reduce((sum, source) => sum + source.totalCount, 0);
    const converted = data.reduce((sum, source) => sum + source.convertedCount, 0);

    res.json({
      success: true,
      data,
      summary: { total, converted, conversionRate: total ? (converted / total) * 100 : 0 },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSalesPerformanceReport = async (req, res) => {
  try {
    const dateRange = getDateRange(req.query);
    let baseDealMatch = {
      isDeleted: { $ne: true },
      $or: [{ status: 'won' }, { stage: 'closed-won' }],
    };

    if (!isTeamManagerOrAdmin(req.user)) {
      const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
      const ownerCond = ownUserId
        ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
        : { assignedTo: { $in: assigneeIds } };
      baseDealMatch = intersectQuery(baseDealMatch, ownerCond);
    }

    const dealMatch = await applyTenantScope(baseDealMatch, req.user, 'deal');
    const pipeline = [
      { $match: dealMatch },
      {
        $addFields: {
          reportDate: { $ifNull: ['$closedDate', { $ifNull: ['$wonDate', '$updatedAt'] }] },
        },
      },
    ];
    if (dateRange) pipeline.push({ $match: { reportDate: dateRange } });
    pipeline.push({
      $group: {
        _id: '$assignedTo',
        dealsWon: { $sum: 1 },
        revenue: { $sum: { $ifNull: ['$value', 0] } },
      },
    });

    const grouped = await Deal.aggregate(pipeline);
    const assignedIds = grouped.map((item) => item._id).filter(Boolean);
    const [users, employees] = assignedIds.length
      ? await Promise.all([
          User.find({ _id: { $in: assignedIds } }).select('name email').lean(),
          Employee.find({ _id: { $in: assignedIds } }).populate('user', 'name email').select('employeeId user').lean(),
        ])
      : [[], []];
    const usersById = new Map(users.map((user) => [user._id.toString(), user]));
    const empsById = new Map(employees.map((emp) => [emp._id.toString(), emp]));
    const data = grouped.map((item) => {
      const key = item._id ? item._id.toString() : '';
      const emp = empsById.get(key);
      const usr = usersById.get(key);
      return {
        name: emp?.user?.name || usr?.name || emp?.employeeId || 'Unassigned',
        dealsWon: item.dealsWon,
        revenue: item.revenue,
      };
    });

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getMarketingROIReport = async (req, res) => {
  try {
    const canViewMarketing = isTeamManagerOrAdmin(req.user) || (await hasModulePermission(req.user, 'marketing'));
    if (!canViewMarketing) {
      return res.status(403).json({ success: false, message: 'Access denied to marketing ROI report' });
    }
    const dateRange = getDateRange(req.query);
    let baseQuery = dateRange ? { createdAt: dateRange } : {};
    if (!isTeamManagerOrAdmin(req.user)) {
      baseQuery = intersectQuery(baseQuery, { createdBy: req.user._id });
    }
    const query = await applyTenantScope(baseQuery, req.user, 'default');
    const data = await Campaign.find(query, 'name budget actualSpend roi metrics').sort({ createdAt: -1 });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};