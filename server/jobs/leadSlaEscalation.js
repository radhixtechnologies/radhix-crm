const Company = require('../models/Company');
const Lead = require('../models/Lead');
const Employee = require('../models/Employee');
const Notification = require('../models/Notification');
const { recordLeadRemarkAndFollowUp } = require('../utils/followUpSync');
const { isWorkingDay, toIstParts } = require('../utils/businessHours');

const isWithinBusinessWindow = (now = new Date(), company = {}) => {
  const holidays = Array.isArray(company.leadRouting?.holidays) ? company.leadRouting.holidays : [];
  if (!isWorkingDay(now, { holidays })) return false;
  const { minutes } = toIstParts(now);
  return minutes >= 9 * 60 + 30 && minutes <= 19 * 60;
};

const runLeadSlaEscalation = async (now = new Date()) => {
  const companies = await Company.find({ 'leadRouting.slaAutoReassignEnabled': true }).lean();
  if (!companies.length) return { checkedCompanies: 0, reassigned: 0 };

  let reassigned = 0;

  for (const company of companies) {
    try {
      if (!isWithinBusinessWindow(now, company)) continue;
      const slaHours = Math.min(72, Math.max(1, Number(company.leadRouting?.slaHours) || 4));
      const cutoff = new Date(now.getTime() - slaHours * 3600000);

      const salesPool = await Employee.find({
        company: company._id,
        status: 'active',
        deletedAt: null,
        department: { $regex: /sales/i },
      })
        .sort({ employeeId: 1, createdAt: 1 })
        .select('_id user employeeId')
        .lean();

      if (salesPool.length === 0) continue;

      const staleLeads = await Lead.find({
        tenantCompany: company._id,
        isDeleted: { $ne: true },
        status: 'new',
        lastActivityDate: null,
        assignedTo: { $ne: null },
        createdAt: { $lte: cutoff },
        $or: [{ slaEscalatedAt: null }, { slaEscalatedAt: { $lte: cutoff } }],
      }).limit(25);

      for (const lead of staleLeads) {
        const previousAssigneeId = String(lead.assignedTo);
        const candidates = salesPool.filter((rep) => String(rep._id) !== previousAssigneeId);
        const nextRep = candidates.length > 0 ? candidates[reassigned % candidates.length] : salesPool[0];

        if (String(nextRep._id) !== previousAssigneeId) {
          lead.assignedTo = nextRep._id;
        }
        lead.slaEscalatedAt = new Date();

        await recordLeadRemarkAndFollowUp({
          lead,
          user: { _id: lead.createdBy || lead._id, name: 'SLA Escalation Guard' },
          content: `⏱️ SLA Guard (${slaHours}h untouched): Lead auto-reassigned for immediate callback.`,
          remarkType: 'remark',
          createFollowUpTask: false,
        });

        if (nextRep.user) {
          Notification.create({
            user: nextRep.user,
            title: '🚨 SLA Hot-Lead Reassigned to You',
            message: `${lead.name} was untouched for ${slaHours}h — please contact immediately!`,
            type: 'warning',
            actionUrl: `/sales/leads/${lead._id}`,
          }).catch(() => {});
        }

        reassigned += 1;
      }
    } catch (err) {
      console.warn(`[Lead SLA Cron] Company ${company._id} check failed:`, err.message);
    }
  }

  return { checkedCompanies: companies.length, reassigned };
};

module.exports = runLeadSlaEscalation;
