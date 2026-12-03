const Company = require('../models/Company');
const GymMember = require('../models/GymMember');
const InstituteFee = require('../models/InstituteFee');
const AutomotiveServiceJob = require('../models/AutomotiveServiceJob');
const IndustryBooking = require('../models/IndustryBooking');
const Notification = require('../models/Notification');
const { sendMetaCloudMessage } = require('../services/whatsappService');
const { normalizePhoneDigits10 } = require('../utils/leadIntake');

const collectRetentionCandidates = async (companyId = null) => {
  const now = new Date();
  const in7Days = new Date(now.getTime() + 7 * 86400000);
  const tomorrow = new Date(now.getTime() + 24 * 3600000);
  const compFilter = companyId ? { company: companyId } : {};

  // 1. Gym memberships expiring within next 7 days
  const expiringGymMembers = await GymMember.find({
    ...compFilter,
    membershipStatus: 'active',
    membershipEnd: { $gte: now, $lte: in7Days },
  })
    .limit(50)
    .lean();

  // 2. Coaching / Institute overdue or pending installments due by tomorrow
  const feeDocs = await InstituteFee.find({
    ...compFilter,
    'installments.status': { $in: ['pending', 'partial', 'overdue'] },
  })
    .populate('student', 'name phone guardianPhone studentId')
    .populate('course', 'name')
    .limit(50)
    .lean();

  const dueInstallments = [];
  for (const fee of feeDocs) {
    if (!fee.student) continue;
    const dueList = (fee.installments || []).filter(
      (ins) =>
        ['pending', 'partial', 'overdue'].includes(ins.status) &&
        ins.dueDate &&
        new Date(ins.dueDate) <= tomorrow
    );
    if (dueList.length > 0) {
      const nextDue = dueList[0];
      const balance = Math.max(0, (Number(nextDue.amount) || 0) - (Number(nextDue.paidAmount) || 0));
      dueInstallments.push({
        feeId: fee._id,
        studentName: fee.student.name,
        studentId: fee.student.studentId,
        phone: fee.student.guardianPhone || fee.student.phone,
        courseName: fee.course?.name || 'Course',
        dueDate: nextDue.dueDate,
        dueAmount: balance,
      });
    }
  }

  // 3. Automotive service jobs completed ~180 days ago (periodic 6-month service due)
  const sixMonthsAgoEnd = new Date(now.getTime() - 175 * 86400000);
  const sixMonthsAgoStart = new Date(now.getTime() - 195 * 86400000);
  const serviceDueJobs = await AutomotiveServiceJob.find({
    ...compFilter,
    status: 'completed',
    completedAt: { $gte: sixMonthsAgoStart, $lte: sixMonthsAgoEnd },
  })
    .populate('customer', 'name phone')
    .populate('vehicle', 'registrationNumber make model')
    .limit(50)
    .lean();

  // 4. Today & Tomorrow confirmed/pending Online Bookings
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const upcomingBookings = await IndustryBooking.find({
    ...(companyId ? { tenantCompany: companyId } : {}),
    status: { $in: ['pending', 'confirmed'] },
    preferredDate: { $gte: todayStart, $lte: tomorrow },
  })
    .sort({ preferredDate: 1 })
    .limit(50)
    .lean();

  return {
    expiringGymMembers,
    dueInstallments,
    serviceDueJobs,
    upcomingBookings,
  };
};

const runForSingleCompany = async ({ companyId = null, companyName = 'Radhix Technologies' } = {}) => {
  const candidates = await collectRetentionCandidates(companyId);
  let sentCount = 0;

  const WhatsAppMessage = require('../models/WhatsAppMessage');
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const dispatchOnceToday = async (phone, contactName, body) => {
    const digits10 = normalizePhoneDigits10(phone);
    if (!digits10) return false;
    const alreadySentToday = await WhatsAppMessage.exists({
      ...(companyId ? { tenantCompany: companyId } : {}),
      phoneDigits: digits10,
      direction: 'outbound',
      createdAt: { $gte: todayStart },
      body: { $regex: /reminder|renewal|service due|installment|appointment/i },
    });
    if (alreadySentToday) return false;

    const waRes = await sendMetaCloudMessage(phone, body);
    if (waRes?.success) {
      await WhatsAppMessage.create({
        tenantCompany: companyId || null,
        phoneDigits: digits10,
        displayPhone: String(phone),
        contactName: contactName || '',
        direction: 'outbound',
        body,
        waMessageId: waRes.messageId || '',
        status: waRes.simulated ? 'simulated' : 'sent',
        isReadByTeam: true,
      }).catch(() => {});
      sentCount += 1;
      return true;
    }
    return false;
  };

  for (const m of candidates.expiringGymMembers) {
    const expStr = new Date(m.membershipEnd).toLocaleDateString('en-IN');
    const msg = `Namaste ${m.name} ji! Aapki ${companyName} Gym (${m.plan}) membership ${expStr} ko expire ho rahi hai. Aaj renew karne par special renewal discount payein!`;
    await dispatchOnceToday(m.phone, m.name, msg);
  }

  for (const ins of candidates.dueInstallments) {
    const dueStr = new Date(ins.dueDate).toLocaleDateString('en-IN');
    const msg = `Namaste ${ins.studentName} ji (${ins.courseName})! Aapki ₹${Number(ins.dueAmount).toLocaleString('en-IN')} ki fee installment due date ${dueStr} hai. UPI ya office desk par jama karwayein.`;
    await dispatchOnceToday(ins.phone, ins.studentName, msg);
  }

  for (const job of candidates.serviceDueJobs) {
    if (!job.customer?.phone) continue;
    const carLabel = `${job.vehicle?.make || ''} ${job.vehicle?.model || ''} (${job.vehicle?.registrationNumber || ''})`.trim();
    const msg = `Namaste ${job.customer.name} ji! Aapki ${carLabel} ki 6-month periodic service due hai. Free pickup aur priority workshop slot ke liye reply karein.`;
    await dispatchOnceToday(job.customer.phone, job.customer.name, msg);
  }

  if (sentCount > 0 && companyId) {
    const companyDoc = await Company.findById(companyId).select('owner').lean();
    if (companyDoc?.owner) {
      Notification.create({
        user: companyDoc.owner,
        title: `🤖 Industry Retention Run: ${sentCount} Reminders Sent`,
        message: 'Automated WhatsApp reminders sent for expiring memberships, due fees & vehicle service.',
        type: 'success',
        actionUrl: '/industry/automation',
      }).catch(() => {});
    }
  }

  return {
    checked: {
      gymExpiring: candidates.expiringGymMembers.length,
      instituteFeesDue: candidates.dueInstallments.length,
      autoServiceDue: candidates.serviceDueJobs.length,
      upcomingBookings: candidates.upcomingBookings.length,
    },
    sentCount,
  };
};

const runIndustryRetentionReminders = async ({ companyId = null, companyName = '' } = {}) => {
  if (companyId) {
    return runForSingleCompany({ companyId, companyName: companyName || 'Radhix Technologies' });
  }

  const companies = await Company.find({ 'subscription.status': { $in: ['trial', 'active'] } })
    .select('name branding.companyDisplayName')
    .lean();

  if (!companies.length) {
    return {
      checked: { gymExpiring: 0, instituteFeesDue: 0, autoServiceDue: 0, upcomingBookings: 0 },
      sentCount: 0,
    };
  }

  const totals = {
    checked: { gymExpiring: 0, instituteFeesDue: 0, autoServiceDue: 0, upcomingBookings: 0 },
    sentCount: 0,
  };

  for (const comp of companies) {
    const displayName = comp.branding?.companyDisplayName || comp.name || 'Radhix Technologies';
    const res = await runForSingleCompany({ companyId: comp._id, companyName: displayName });
    totals.checked.gymExpiring += res.checked.gymExpiring;
    totals.checked.instituteFeesDue += res.checked.instituteFeesDue;
    totals.checked.autoServiceDue += res.checked.autoServiceDue;
    totals.checked.upcomingBookings += res.checked.upcomingBookings;
    totals.sentCount += res.sentCount;
  }

  return totals;
};

module.exports = runIndustryRetentionReminders;
module.exports.collectRetentionCandidates = collectRetentionCandidates;
