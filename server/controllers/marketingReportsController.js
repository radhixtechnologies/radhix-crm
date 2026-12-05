const Campaign = require('../models/Campaign');
const Email = require('../models/Email');
const Lead = require('../models/Lead');
const { applyTenantScope } = require('../utils/tenantHelper');

const buildDateRangeMatch = (startDate, endDate) => {
  if (!startDate && !endDate) return null;
  const range = {};
  if (startDate) {
    const start = new Date(startDate);
    if (!Number.isNaN(start.getTime())) range.$gte = start;
  }
  if (endDate) {
    const end = new Date(endDate);
    if (!Number.isNaN(end.getTime())) {
      end.setHours(23, 59, 59, 999);
      range.$lte = end;
    }
  }
  return Object.keys(range).length ? range : null;
};

const base = (res, e) => res.status(500).json({ success: false, message: e.message });

exports.getMarketingOverview = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const dateRange = buildDateRangeMatch(startDate, endDate);
    const createdAtFilter = dateRange ? { createdAt: dateRange } : {};

    const [campaignQuery, emailQuery, leadQuery] = await Promise.all([
      applyTenantScope(createdAtFilter, req.user, 'default'),
      applyTenantScope(createdAtFilter, req.user, 'default'),
      applyTenantScope(createdAtFilter, req.user, 'lead'),
    ]);

    const [campaigns, emails, leads] = await Promise.all([
      Campaign.find(campaignQuery).select('status budget actualSpend metrics roi').lean(),
      Email.find(emailQuery).select('status metrics openRate clickRate').lean(),
      Lead.find(leadQuery).select('status convertedToClient convertedToContact').lean(),
    ]);

    const totalCampaigns = campaigns.length;
    const activeCampaigns = campaigns.filter((c) => c.status === 'active').length;
    const totalSpend = campaigns.reduce((sum, c) => sum + Number(c.actualSpend || c.budget || 0), 0);
    const totalRevenue = campaigns.reduce((sum, c) => sum + Number(c.metrics?.revenue || 0), 0);
    const roi = totalSpend > 0 ? ((totalRevenue - totalSpend) / totalSpend) * 100 : 0;

    const totalSent = emails.reduce((sum, e) => sum + Number(e.metrics?.sent || 0), 0);
    const sentEmails = emails.filter((e) => Number(e.metrics?.sent || 0) > 0 || e.status === 'sent');
    const avgOpenRate = sentEmails.length > 0
      ? sentEmails.reduce((sum, e) => sum + Number(e.openRate || 0), 0) / sentEmails.length
      : 0;

    const totalLeads = leads.length;
    const convertedLeads = leads.filter(
      (l) => l.status === 'converted' || l.convertedToClient || l.convertedToContact
    ).length;
    const avgConversionRate = totalLeads > 0 ? (convertedLeads / totalLeads) * 100 : 0;

    res.json({
      success: true,
      data: {
        campaigns: {
          total: totalCampaigns,
          active: activeCampaigns,
          totalSpend,
          totalRevenue,
          roi,
        },
        emails: {
          total: emails.length,
          totalSent,
          avgOpenRate,
        },
        leads: {
          total: totalLeads,
          converted: convertedLeads,
          avgConversionRate,
        },
      },
    });
  } catch (e) {
    base(res, e);
  }
};

exports.getCampaignPerformanceReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const dateRange = buildDateRangeMatch(startDate, endDate);
    const baseQuery = dateRange ? { createdAt: dateRange } : {};
    const query = await applyTenantScope(baseQuery, req.user, 'default');

    const campaigns = await Campaign.find(query)
      .select('name type status budget actualSpend metrics roi conversionRate createdAt')
      .sort({ createdAt: -1 })
      .lean();

    const report = campaigns.map((c) => {
      const spend = Number(c.actualSpend || 0);
      const rev = Number(c.metrics?.revenue || 0);
      const computedRoi = spend > 0 ? ((rev - spend) / spend) * 100 : Number(c.roi || 0);
      const totalLeads = Number(c.metrics?.totalLeads || 0);
      const convertedLeads = Number(c.metrics?.convertedLeads || 0);
      const conversionRate = totalLeads > 0 ? (convertedLeads / totalLeads) * 100 : Number(c.conversionRate || 0);
      return {
        ...c,
        roi: computedRoi,
        conversionRate,
      };
    });

    res.json({ success: true, data: { report } });
  } catch (e) {
    base(res, e);
  }
};

exports.getEmailAnalyticsReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const dateRange = buildDateRangeMatch(startDate, endDate);
    const baseQuery = dateRange ? { createdAt: dateRange } : {};
    const query = await applyTenantScope(baseQuery, req.user, 'default');

    const report = await Email.find(query)
      .populate('campaign', 'name')
      .select('subject campaign status metrics openRate clickRate bounceRate sentDate createdAt')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: { report } });
  } catch (e) {
    base(res, e);
  }
};

exports.getLeadSourceAnalysis = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const dateRange = buildDateRangeMatch(startDate, endDate);
    const baseQuery = dateRange ? { createdAt: dateRange } : {};
    const query = await applyTenantScope(baseQuery, req.user, 'lead');

    const analysis = await Lead.aggregate([
      { $match: query },
      {
        $group: {
          _id: '$source',
          count: { $sum: 1 },
          converted: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$status', 'converted'] },
                    { $ne: ['$convertedToClient', null] },
                    { $ne: ['$convertedToContact', null] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
      { $sort: { count: -1 } },
    ]);

    res.json({
      success: true,
      data: {
        analysis: analysis.map((item) => ({
          _id: item._id || 'unknown',
          source: item._id || 'Unknown',
          count: item.count,
          converted: item.converted,
        })),
      },
    });
  } catch (e) {
    base(res, e);
  }
};

exports.getConversionFunnel = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const dateRange = buildDateRangeMatch(startDate, endDate);
    const baseQuery = dateRange ? { createdAt: dateRange } : {};
    const query = await applyTenantScope(baseQuery, req.user, 'lead');

    const [totalLeads, contactedLeads, qualifiedLeads, convertedLeads] = await Promise.all([
      Lead.countDocuments(query),
      Lead.countDocuments({ ...query, status: { $in: ['contacted', 'qualified', 'converted'] } }),
      Lead.countDocuments({ ...query, status: { $in: ['qualified', 'converted'] } }),
      Lead.countDocuments({
        ...query,
        $or: [{ status: 'converted' }, { convertedToClient: { $ne: null } }],
      }),
    ]);

    res.json({
      success: true,
      data: {
        totalLeads,
        contactedLeads,
        qualifiedLeads,
        convertedLeads,
        conversionRate: totalLeads > 0 ? Number(((convertedLeads / totalLeads) * 100).toFixed(1)) : 0,
      },
    });
  } catch (e) {
    base(res, e);
  }
};

const csvEscape = (value) => {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

exports.exportMarketingReport = async (req, res) => {
  try {
    const { reportType = 'overview', filters = {} } = req.body || {};
    const dateRange = buildDateRangeMatch(filters.startDate, filters.endDate);
    const createdAtFilter = dateRange ? { createdAt: dateRange } : {};

    let rows = [];
    if (reportType === 'campaigns') {
      const q = await applyTenantScope(createdAtFilter, req.user, 'default');
      const items = await Campaign.find(q).sort({ createdAt: -1 }).lean();
      rows = [
        ['Name', 'Type', 'Status', 'Budget', 'Actual Spend', 'Leads', 'ROI (%)'],
        ...items.map((c) => [
          c.name,
          c.type,
          c.status,
          c.budget || 0,
          c.actualSpend || 0,
          c.metrics?.totalLeads || 0,
          Number(c.roi || 0).toFixed(1),
        ]),
      ];
    } else if (reportType === 'emails') {
      const q = await applyTenantScope(createdAtFilter, req.user, 'default');
      const items = await Email.find(q).populate('campaign', 'name').sort({ createdAt: -1 }).lean();
      rows = [
        ['Subject', 'Campaign', 'Status', 'Sent', 'Delivered', 'Opened', 'Clicked', 'Open Rate (%)'],
        ...items.map((em) => [
          em.subject,
          em.campaign?.name || '',
          em.status,
          em.metrics?.sent || 0,
          em.metrics?.delivered || 0,
          em.metrics?.opened || 0,
          em.metrics?.clicked || 0,
          Number(em.openRate || 0).toFixed(1),
        ]),
      ];
    } else if (reportType === 'leads') {
      const q = await applyTenantScope(createdAtFilter, req.user, 'lead');
      const agg = await Lead.aggregate([
        { $match: q },
        { $group: { _id: '$source', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);
      rows = [['Source', 'Total Leads'], ...agg.map((item) => [item._id || 'Unknown', item.count])];
    } else {
      const [cq, eq, lq] = await Promise.all([
        applyTenantScope(createdAtFilter, req.user, 'default'),
        applyTenantScope(createdAtFilter, req.user, 'default'),
        applyTenantScope(createdAtFilter, req.user, 'lead'),
      ]);
      const [cCount, eCount, lCount] = await Promise.all([
        Campaign.countDocuments(cq),
        Email.countDocuments(eq),
        Lead.countDocuments(lq),
      ]);
      rows = [
        ['Metric', 'Value'],
        ['Total Campaigns', cCount],
        ['Total Email Campaigns', eCount],
        ['Total Leads', lCount],
      ];
    }

    const csv = rows.map((row) => row.map(csvEscape).join(',')).join('\n');
    res.json({
      success: true,
      data: {
        filename: `marketing-${reportType}-report-${new Date().toISOString().slice(0, 10)}.csv`,
        mimeType: 'text/csv;charset=utf-8',
        content: csv,
      },
    });
  } catch (e) {
    base(res, e);
  }
};
