const Ticket = require('../models/Ticket');
const Notification = require('../models/Notification');
const { isWorkingDay, toIstParts } = require('../utils/businessHours');

const FIRST_RESPONSE_HOURS = { urgent: 1, critical: 1, high: 2, medium: 6, low: 12 };
const RESOLUTION_HOURS = { urgent: 4, critical: 4, high: 8, medium: 24, low: 48 };

const isWithinSupportHours = (now = new Date()) => {
  if (!isWorkingDay(now)) return false;
  const { minutes } = toIstParts(now);
  return minutes >= 9 * 60 + 30 && minutes <= 19 * 60;
};

const evaluateTicketSla = (ticket, now = new Date()) => {
  const ageHours = (now.getTime() - new Date(ticket.createdAt).getTime()) / 3600000;
  const p = String(ticket.priority || 'medium').toLowerCase();
  const firstLimit = FIRST_RESPONSE_HOURS[p] || 6;
  const resLimit = RESOLUTION_HOURS[p] || 24;
  return {
    firstResponseBreached: !ticket.sla?.firstResponseAt && ageHours >= firstLimit,
    resolutionBreached: ageHours >= resLimit,
  };
};

const runTicketSlaGuard = async (now = new Date()) => {
  if (!isWithinSupportHours(now)) return { skipped: true, breached: 0 };

  const openTickets = await Ticket.find({
    status: { $nin: ['resolved', 'closed'] },
    $or: [{ 'sla.isFirstResponseBreached': { $ne: true } }, { 'sla.isResolutionBreached': { $ne: true } }],
  }).limit(100);

  let breached = 0;
  for (const t of openTickets) {
    const check = evaluateTicketSla(t, now);
    let dirty = false;
    if (check.firstResponseBreached && !t.sla?.isFirstResponseBreached) {
      t.sla = { ...(t.sla || {}), isFirstResponseBreached: true };
      dirty = true;
    }
    if (check.resolutionBreached && !t.sla?.isResolutionBreached) {
      t.sla = { ...(t.sla || {}), isResolutionBreached: true };
      dirty = true;
    }
    if (!dirty) continue;
    await t.save();
    breached += 1;
    if (t.createdBy) {
      Notification.create({
        user: t.createdBy,
        title: `SLA Breach: ${t.ticketNumber || 'Support Ticket'}`,
        message: `"${t.subject}" crossed its ${t.priority} SLA window during business hours.`,
        type: 'warning',
        actionUrl: `/support/tickets/${t._id}`,
      }).catch(() => {});
    }
  }
  return { checked: openTickets.length, breached };
};

runTicketSlaGuard.evaluateTicketSla = evaluateTicketSla;
runTicketSlaGuard.isWithinSupportHours = isWithinSupportHours;

module.exports = runTicketSlaGuard;
