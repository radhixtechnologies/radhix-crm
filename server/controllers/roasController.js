const mongoose = require('mongoose');
const AdSpendEntry = require('../models/AdSpendEntry');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const computeRoasMetrics = ({ spend = 0, leads = 0, wonCount = 0, revenue = 0 }) => {
  const s = Math.max(0, Number(spend) || 0);
  const l = Math.max(0, Number(leads) || 0);
  const w = Math.max(0, Number(wonCount) || 0);
  const r = Math.max(0, Number(revenue) || 0);
  return {
    cpl: l > 0 ? Math.round((s / l) * 100) / 100 : 0,
    conversionRate: l > 0 ? Math.round((w / l) * 1000) / 10 : 0,
    roas: s > 0 ? Math.round((r / s) * 100) / 100 : 0,
  };
};

exports.computeRoasMetrics = computeRoasMetrics;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const leadScope = await applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'lead');
    const dealScope = await applyTenantScope({ isDeleted: { $ne: true }, stage: { $in: ['closed-won', 'won', 'Closed Won'] } }, req.user, 'deal');

    const [entries, leadsBySource, wonDeals] = await Promise.all([
      AdSpendEntry.find(scope).sort({ month: -1, createdAt: -1 }).lean(),
      Lead.aggregate([{ $match: leadScope }, { $group: { _id: '$source', count: { $sum: 1 } } }]),
      Deal.aggregate([{ $match: dealScope }, { $group: { _id: '$source', count: { $sum: 1 }, revenue: { $sum: '$value' } } }]),
    ]);

    const leadMap = Object.fromEntries(leadsBySource.map((r) => [String(r._id || 'other').toLowerCase(), r.count]));
    const dealMap = Object.fromEntries(wonDeals.map((r) => [String(r._id || 'other').toLowerCase(), { count: r.count, revenue: r.revenue || 0 }]));

    const totalSpend = entries.reduce((sum, e) => sum + Number(e.spendAmount || 0), 0);
    const totalLeads = Object.values(leadMap).reduce((sum, c) => sum + c, 0);
    const totalWon = Object.values(dealMap).reduce((sum, d) => sum + d.count, 0);
    const totalRevenue = Object.values(dealMap).reduce((sum, d) => sum + d.revenue, 0);

    const bySource = ['meta', 'ads', 'website', 'referral', 'campaign', 'social-media', 'indiamart', 'justdial', 'other'].map((src) => {
      const spend = entries.filter((e) => (e.sourceKey || e.platform) === src).reduce((s, e) => s + Number(e.spendAmount || 0), 0);
      const leads = leadMap[src] || 0;
      const directDeal = dealMap[src] || { count: 0, revenue: 0 };
      const mappedDeal = src === 'meta' && !directDeal.count ? (dealMap.ads || { count: 0, revenue: 0 }) : directDeal;
      return { source: src, spend, leads, wonCount: mappedDeal.count, revenue: mappedDeal.revenue, ...computeRoasMetrics({ spend, leads, wonCount: mappedDeal.count, revenue: mappedDeal.revenue }) };
    });

    res.json({
      success: true,
      data: {
        summary: { totalSpend, totalLeads, totalWon, totalRevenue, ...computeRoasMetrics({ spend: totalSpend, leads: totalLeads, wonCount: totalWon, revenue: totalRevenue }) },
        bySource,
        entries,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createEntry = async (req, res) => {
  try {
    const { platform = 'meta', campaignName, month, spendAmount, impressions = 0, clicks = 0, sourceKey = '', notes = '' } = req.body || {};
    if (!campaignName || !month || Number(spendAmount) < 0) {
      return res.status(400).json({ success: false, message: 'Campaign name, month (YYYY-MM), and spend amount are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await AdSpendEntry.create({
      company: companyId || null,
      platform: ['meta', 'google', 'linkedin', 'youtube', 'other'].includes(platform) ? platform : 'meta',
      campaignName: String(campaignName).trim(),
      month: String(month).trim(),
      spendAmount: Number(spendAmount) || 0,
      impressions: Math.max(0, Number(impressions) || 0),
      clicks: Math.max(0, Number(clicks) || 0),
      sourceKey: String(sourceKey || platform || 'meta').trim().toLowerCase(),
      notes: String(notes || '').trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Ad spend logged for "${doc.campaignName}"!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteEntry = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await AdSpendEntry.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Ad spend entry not found.' });
    res.json({ success: true, message: 'Ad spend entry removed.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
