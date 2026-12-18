const sendReport = require('../services/reportWorkbook');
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

const getDateRange = ({ startDate, endDate }) => {
  for (const value of [startDate, endDate]) {
    if (!value) continue;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
      throw Object.assign(new Error('Choose valid calendar dates'), { statusCode: 400 });
    }
  }
  if (startDate && endDate && startDate > endDate) {
    throw Object.assign(new Error('Start date must precede end date'), { statusCode: 400 });
  }
  if (!startDate && !endDate) return null;
  const range = {};
  if (startDate) range.$gte = new Date(startDate + 'T00:00:00+05:30');
  if (endDate) range.$lt = new Date(Date.parse(endDate + 'T00:00:00+05:30') + 86400000);
  return range;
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

    await sendReport(req, res, 'leads', data, { total, converted, conversionRate: total ? (converted / total) * 100 : 0 });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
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
        _id: { owner: '$assignedTo', currency: { $ifNull: ['$currency', 'INR'] } },
        dealsWon: { $sum: 1 },
        revenue: { $sum: { $ifNull: ['$value', 0] } },
      },
    });

    const grouped = await Deal.aggregate(pipeline);
    const assignedIds = grouped.map((item) => item._id.owner).filter(Boolean);
    const [users, employees] = assignedIds.length
      ? await Promise.all([
          User.find({ _id: { $in: assignedIds } }).select('name email').lean(),
          Employee.find({ _id: { $in: assignedIds } }).populate('user', 'name email').select('employeeId user').lean(),
        ])
      : [[], []];
    const usersById = new Map(users.map((user) => [user._id.toString(), user]));
    const empsById = new Map(employees.map((emp) => [emp._id.toString(), emp]));
    const data = grouped.map((item) => {
      const key = item._id.owner ? item._id.owner.toString() : '';
      const emp = empsById.get(key);
      const usr = usersById.get(key);
      return {
        name: emp?.user?.name || usr?.name || emp?.employeeId || 'Unassigned',
        currency: item._id.currency,
        dealsWon: item.dealsWon,
        revenue: item.revenue,
      };
    });

    await sendReport(req, res, 'sales', data);
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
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
    const data = await Campaign.find(query, 'name budget actualSpend roi currency metrics.revenue').sort({ createdAt: -1 });
    await sendReport(req, res, 'marketing', data);
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};
exports.getTeamReport = async (req, res) => {
  try {
    const range = getDateRange(req.query);
    const query = await applyTenantScope({ deletedAt: null }, req.user, 'employee');
    const employees = await Employee.find(query).select('department').lean();
    const ids = employees.map(employee => employee._id);
    const byEmployee = new Map(employees.map(employee => [String(employee._id), employee.department || 'Unassigned']));
    const [attendance, tasks] = await Promise.all([
      require('../models/Attendance').aggregate([
        { $match: { employee: { $in: ids }, ...(range && { date: range }) } },
        { $group: { _id: '$employee', hours: { $sum: '$hoursWorked' }, records: { $sum: 1 } } },
      ]),
      require('../models/Task').aggregate([
        { $match: { assignedTo: { $in: ids }, ...(range && { createdAt: range }) } },
        { $group: { _id: '$assignedTo', assigned: { $sum: 1 },
          completed: { $sum: { $cond: [{ $in: ['$status', ['completed', 'approved_by_admin', 'approved_by_superadmin']] }, 1, 0] } } } },
      ]),
    ]);
    const groups = new Map();
    for (const row of [...attendance, ...tasks]) {
      const name = byEmployee.get(String(row._id));
      const totals = groups.get(name) || { name, hours: 0, records: 0, assigned: 0, completed: 0 };
      for (const key of ['hours', 'records', 'assigned', 'completed']) totals[key] += row[key] || 0;
      groups.set(name, totals);
    }
    await sendReport(req, res, 'team', [...groups.values()]);
  } catch (error) { res.status(error.statusCode || 500).json({ success: false, message: error.message }); }
};

exports.getInvoiceReport = async (req, res) => {
  try {
    const range = getDateRange(req.query);
    const match = { status: { $nin: ['draft', 'cancelled'] }, ...(range && { issueDate: range }) };
    if ((req.user.role?.slug || req.user.role) !== 'super_admin') {
      const company = await require('../utils/tenantHelper').getTenantCompanyId(req.user);
      if (!company) return res.status(403).json({ success: false, message: 'Company required' });
      match.company = new (require('mongoose').Types.ObjectId)(company);
    }
    const data = await require('../models/Invoice').aggregate([
      { $match: match },
      { $group: { _id: '$status', invoices: { $sum: 1 }, billed: { $sum: '$total' },
        received: { $sum: { $cond: [{ $eq: ['$status', 'paid'] }, '$total', { $ifNull: ['$amountPaid', 0] }] } } } },
      { $project: { name: '$_id', billed: 1, received: 1, invoices: 1, outstanding: { $subtract: ['$billed', '$received'] } } },
    ]);
    await sendReport(req, res, 'invoices', data);
  } catch (error) { res.status(error.statusCode || 500).json({ success: false, message: error.message }); }
};
