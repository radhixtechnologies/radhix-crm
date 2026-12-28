const mongoose = require('mongoose');
const SalesTarget = require('../../models/SalesTarget');
const Company = require('../../models/Company');
const User = require('../../models/User');
const Employee = require('../../models/Employee');
const Lead = require('../../models/Lead');
const Deal = require('../../models/Deal');
const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const FollowUp = require('../../models/FollowUp');
const FieldVisit = require('../../models/FieldVisit');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { getRoleSlug } = require('../../middlewares/auth');
const { sendEmail } = require('../../utils/emailService');

const isManagerOrAdmin = (user) => {
  const role = getRoleSlug(user);
  return role === 'super_admin' || role === 'admin' || role?.endsWith('_manager') || role?.endsWith('_admin');
};

const getCurrentMonthKey = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getMonthBounds = (monthKey) => {
  const [y, m] = String(monthKey || getCurrentMonthKey()).split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  return { start, end };
};

const buildMorningBriefingData = async (companyId) => {
  const now = new Date();
  const yesterdayStart = new Date(now);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  yesterdayStart.setHours(0, 0, 0, 0);
  const yesterdayEnd = new Date(yesterdayStart);
  yesterdayEnd.setHours(23, 59, 59, 999);
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const leadFilter = { isDeleted: { $ne: true }, ...(companyId ? { tenantCompany: companyId } : {}) };
  const invoiceFilter = companyId ? { company: companyId } : {};
  const dealFilter = companyId ? { tenantCompany: companyId } : {};
  const paymentFilter = companyId ? { company: companyId } : {};

  const [
    yesterdayLeads,
    totalOpenLeads,
    todayFollowUps,
    overdueFollowUps,
    yesterdayRevenueAgg,
    monthRevenueAgg,
    overdueInvoicesAgg,
    wonDealsMonth,
    yesterdayFieldVisits,
    company,
  ] = await Promise.all([
    Lead.countDocuments({ ...leadFilter, createdAt: { $gte: yesterdayStart, $lte: yesterdayEnd } }),
    Lead.countDocuments({ ...leadFilter, status: { $nin: ['converted', 'lost'] } }),
    FollowUp.countDocuments({
      ...(companyId ? { company: companyId } : {}),
      status: { $in: ['pending', 'overdue'] },
      scheduledDate: { $gte: todayStart, $lte: todayEnd },
    }),
    FollowUp.countDocuments({
      ...(companyId ? { company: companyId } : {}),
      status: { $in: ['pending', 'overdue'] },
      scheduledDate: { $lt: todayStart },
    }),
    Payment.aggregate([
      { $match: { ...paymentFilter, status: 'completed', paidAt: { $gte: yesterdayStart, $lte: yesterdayEnd } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]).catch(() => []),
    Payment.aggregate([
      { $match: { ...paymentFilter, status: 'completed', paidAt: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]).catch(() => []),
    Invoice.aggregate([
      { $match: { ...invoiceFilter, status: { $in: ['pending', 'sent', 'partially-paid', 'overdue'] }, dueDate: { $lt: todayStart } } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: { $subtract: ['$total', { $ifNull: ['$amountPaid', 0] }] } } } },
    ]).catch(() => []),
    Deal.countDocuments({ ...dealFilter, $or: [{ status: 'won' }, { stage: 'closed-won' }], updatedAt: { $gte: monthStart } }).catch(() => 0),
    FieldVisit.countDocuments({
      ...(companyId ? { company: companyId } : {}),
      checkInAt: { $gte: yesterdayStart, $lte: yesterdayEnd },
    }).catch(() => 0),
    companyId ? Company.findById(companyId).select('name email briefingSettings').lean() : null,
  ]);

  const yesterdayRevenue = Math.round(yesterdayRevenueAgg?.[0]?.total || 0);
  const monthRevenue = Math.round(monthRevenueAgg?.[0]?.total || 0);
  const overdueCount = overdueInvoicesAgg?.[0]?.count || 0;
  const overdueAmount = Math.round(overdueInvoicesAgg?.[0]?.amount || 0);
  const companyName = company?.name || 'Radhix CRM';
  const dateLabel = now.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  const whatsappText = [
    `*${companyName} — Daily Morning Briefing (${dateLabel})*`,
    `• New Leads (Yesterday): ${yesterdayLeads}`,
    `• Active Pipeline Leads: ${totalOpenLeads}`,
    `• Follow-ups Today: ${todayFollowUps} (Overdue: ${overdueFollowUps})`,
    `• Field Visits (Yesterday): ${yesterdayFieldVisits}`,
    `• Revenue Collected (Yesterday): ₹${yesterdayRevenue.toLocaleString('en-IN')}`,
    `• Revenue Collected (This Month): ₹${monthRevenue.toLocaleString('en-IN')}`,
    `• Deals Won (This Month): ${wonDealsMonth}`,
    `• Overdue Invoices: ${overdueCount} (₹${overdueAmount.toLocaleString('en-IN')})`,
    '',
    'Open Dashboard for full breakdown.',
  ].join('\n');

  return {
    companyName,
    dateLabel,
    metrics: {
      yesterdayLeads,
      totalOpenLeads,
      todayFollowUps,
      overdueFollowUps,
      yesterdayRevenue,
      monthRevenue,
      wonDealsMonth,
      overdueInvoicesCount: overdueCount,
      overdueInvoicesAmount: overdueAmount,
      yesterdayFieldVisits,
    },
    whatsappText,
    briefingSettings: company?.briefingSettings || { enabled: false, sendHourIst: 9, recipientEmails: [] },
  };
};

exports.buildMorningBriefingData = buildMorningBriefingData;

exports.getTargetsAndLeaderboard = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : getCurrentMonthKey();
    const { start, end } = getMonthBounds(month);

    const targetFilter = { month, ...(companyId ? { company: companyId } : {}) };
    const targets = await SalesTarget.find(targetFilter).populate('user', 'name email').lean();

    const userFilter = companyId ? { company: companyId, isActive: true } : { isActive: true };
    const teamUsers = await User.find(userFilter).select('name email role').limit(100).lean();
    const employees = await Employee.find({
      ...(companyId ? { company: companyId } : {}),
      deletedAt: null,
    }).select('_id user').lean();
    const empToUser = new Map(employees.map((e) => [e._id.toString(), e.user?.toString()]));

    const [leads, deals, followUps] = await Promise.all([
      Lead.find({
        isDeleted: { $ne: true },
        ...(companyId ? { tenantCompany: companyId } : {}),
        createdAt: { $gte: start, $lte: end },
      }).select('assignedTo createdBy').lean(),
      Deal.find({
        ...(companyId ? { tenantCompany: companyId } : {}),
        updatedAt: { $gte: start, $lte: end },
        $or: [{ status: 'won' }, { stage: { $in: ['closed-won', 'closed_won', 'won', 'Closed Won'] } }],
      }).select('assignedTo createdBy value status stage updatedAt').lean().catch(() => []),
      FollowUp.find({
        ...(companyId ? { company: companyId } : {}),
        updatedAt: { $gte: start, $lte: end },
      }).select('assignedTo createdBy status').lean().catch(() => []),
    ]);

    const statsByUser = new Map();
    const ensureStat = (uid) => {
      if (!uid) return null;
      const key = uid.toString();
      if (!statsByUser.has(key)) {
        statsByUser.set(key, { leads: 0, deals: 0, revenue: 0, calls: 0 });
      }
      return statsByUser.get(key);
    };

    leads.forEach((l) => {
      const uid = (l.assignedTo && empToUser.get(l.assignedTo.toString())) || l.createdBy;
      const stat = ensureStat(uid);
      if (stat) stat.leads += 1;
    });

    deals.forEach((d) => {
      const assignedStr = d.assignedTo?.toString();
      const uid = (assignedStr && empToUser.get(assignedStr)) || d.assignedTo || d.createdBy;
      const stat = ensureStat(uid);
      if (stat) {
        stat.deals += 1;
        stat.revenue += Number(d.value ?? d.amount ?? 0);
      }
    });

    followUps.forEach((f) => {
      const uid = (f.assignedTo && empToUser.get(f.assignedTo.toString())) || f.createdBy;
      const stat = ensureStat(uid);
      if (stat) stat.calls += 1;
    });

    const targetMap = new Map(targets.map((t) => [t.user?._id?.toString() || t.user?.toString(), t]));
    const leaderboard = teamUsers
      .map((u) => {
        const uid = u._id.toString();
        const t = targetMap.get(uid) || null;
        const actual = statsByUser.get(uid) || { leads: 0, deals: 0, revenue: 0, calls: 0 };
        const revPct = t?.revenueTarget > 0 ? Math.round((actual.revenue / t.revenueTarget) * 100) : 0;
        const leadsPct = t?.leadsTarget > 0 ? Math.round((actual.leads / t.leadsTarget) * 100) : 0;
        const dealsPct = t?.dealsTarget > 0 ? Math.round((actual.deals / t.dealsTarget) * 100) : 0;
        const commissionEstimate = Math.round(
          (actual.revenue * (t?.commissionPercent ?? 0)) / 100 +
          (t?.revenueTarget > 0 && actual.revenue >= t.revenueTarget ? t?.bonusAmount || 0 : 0)
        );
        return {
          userId: uid,
          name: u.name,
          email: u.email,
          hasTarget: Boolean(t),
          target: t,
          actual,
          progress: { revPct, leadsPct, dealsPct },
          commissionEstimate,
        };
      })
      .filter((row) => row.hasTarget || row.actual.leads > 0 || row.actual.deals > 0 || row.actual.calls > 0)
      .sort((a, b) => b.actual.revenue - a.actual.revenue || b.actual.deals - a.actual.deals || b.actual.leads - a.actual.leads);

    const summary = {
      month,
      totalTargetRevenue: targets.reduce((s, t) => s + (t.revenueTarget || 0), 0),
      totalActualRevenue: leaderboard.reduce((s, r) => s + r.actual.revenue, 0),
      totalDealsWon: leaderboard.reduce((s, r) => s + r.actual.deals, 0),
      totalCommissionPool: leaderboard.reduce((s, r) => s + r.commissionEstimate, 0),
    };

    res.json({
      success: true,
      month,
      leaderboard,
      teamUsers,
      summary,
      isManager: isManagerOrAdmin(req.user),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.upsertSalesTarget = async (req, res) => {
  try {
    if (!isManagerOrAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only managers or admins can set sales targets' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const {
      userId,
      month = getCurrentMonthKey(),
      revenueTarget = 0,
      dealsTarget = 0,
      leadsTarget = 0,
      callsTarget = 0,
      commissionPercent = 5,
      bonusAmount = 0,
      notes = '',
    } = req.body || {};

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: 'Valid user is required' });
    }
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return res.status(400).json({ success: false, message: 'Month must be YYYY-MM' });
    }

    const doc = await SalesTarget.findOneAndUpdate(
      { company: companyId || null, user: userId, month },
      {
        $set: {
          revenueTarget: Math.max(0, Number(revenueTarget) || 0),
          dealsTarget: Math.max(0, Number(dealsTarget) || 0),
          leadsTarget: Math.max(0, Number(leadsTarget) || 0),
          callsTarget: Math.max(0, Number(callsTarget) || 0),
          commissionPercent: Math.min(100, Math.max(0, Number(commissionPercent) || 0)),
          bonusAmount: Math.max(0, Number(bonusAmount) || 0),
          notes: String(notes || '').trim(),
          createdBy: req.user._id,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({ success: true, target: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getMorningBriefing = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const briefing = await buildMorningBriefingData(companyId);
    res.json({ success: true, briefing });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateBriefingSettings = async (req, res) => {
  try {
    if (!isManagerOrAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Managers or admins only' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Company workspace required' });
    }
    const { enabled = false, sendHourIst = 9, recipientEmails = [] } = req.body || {};
    const emails = (Array.isArray(recipientEmails) ? recipientEmails : String(recipientEmails).split(','))
      .map((e) => String(e || '').trim().toLowerCase())
      .filter((e) => e.includes('@'))
      .slice(0, 10);

    const company = await Company.findByIdAndUpdate(
      companyId,
      {
        $set: {
          'briefingSettings.enabled': Boolean(enabled),
          'briefingSettings.sendHourIst': Math.min(22, Math.max(6, Number(sendHourIst) || 9)),
          'briefingSettings.recipientEmails': emails,
        },
      },
      { new: true }
    ).select('briefingSettings').lean();

    res.json({ success: true, briefingSettings: company?.briefingSettings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.sendMorningBriefingNow = async (req, res) => {
  try {
    if (!isManagerOrAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Managers or admins only' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const briefing = await buildMorningBriefingData(companyId);
    const recipients = briefing.briefingSettings?.recipientEmails?.length
      ? briefing.briefingSettings.recipientEmails
      : [req.user.email].filter(Boolean);

    if (!recipients.length) {
      return res.status(400).json({ success: false, message: 'No recipient email configured' });
    }

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#f8fafc;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#0f172a;">${briefing.companyName} — Daily Morning Briefing</h2>
        <p style="margin:0 0 18px;color:#64748b;font-size:13px;">${briefing.dateLabel}</p>
        <table style="width:100%;border-collapse:collapse;background:#fff;border-radius:10px;overflow:hidden;">
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">New Leads (Yesterday)</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${briefing.metrics.yesterdayLeads}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">Active Pipeline Leads</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${briefing.metrics.totalOpenLeads}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">Follow-ups Today (Overdue)</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${briefing.metrics.todayFollowUps} (${briefing.metrics.overdueFollowUps})</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">Field Visits (Yesterday)</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${briefing.metrics.yesterdayFieldVisits}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">Revenue Yesterday</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#059669;">₹${briefing.metrics.yesterdayRevenue.toLocaleString('en-IN')}</td></tr>
          <tr><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;">Revenue This Month</td><td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;color:#4f46e5;">₹${briefing.metrics.monthRevenue.toLocaleString('en-IN')}</td></tr>
          <tr><td style="padding:10px 14px;">Overdue Invoices</td><td style="padding:10px 14px;text-align:right;font-weight:700;color:#dc2626;">${briefing.metrics.overdueInvoicesCount} (₹${briefing.metrics.overdueInvoicesAmount.toLocaleString('en-IN')})</td></tr>
        </table>
      </div>
    `;

    await Promise.all(
      recipients.map((to) =>
        sendEmail({
          to,
          subject: `${briefing.companyName} — Daily Morning Briefing (${briefing.dateLabel})`,
          html,
        }).catch(() => null)
      )
    );

    if (companyId) {
      await Company.findByIdAndUpdate(companyId, { $set: { 'briefingSettings.lastSentAt': new Date() } }).catch(() => {});
    }

    res.json({ success: true, sentTo: recipients });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
