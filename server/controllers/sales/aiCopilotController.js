const Lead = require('../../models/Lead');
const Deal = require('../../models/Deal');
const Invoice = require('../../models/Invoice');
const Payment = require('../../models/Payment');
const FollowUp = require('../../models/FollowUp');
const FieldVisit = require('../../models/FieldVisit');
const { getTenantCompanyId } = require('../../utils/tenantHelper');

const SOURCE_WEIGHTS = {
  referral: 22,
  meta: 20,
  google: 20,
  website: 18,
  whatsapp: 18,
  indiamart: 16,
  justdial: 15,
  freelancer: 16,
  social_media: 14,
  walk_in: 19,
  cold_call: 9,
  other: 10,
};

const STAGE_WEIGHTS = {
  qualified: 22,
  proposal: 24,
  negotiation: 28,
  contacted: 12,
  follow_up: 15,
  new: 8,
  lost: 0,
  converted: 30,
};

const scoreSingleLead = (lead) => {
  let score = 0;
  const reasons = [];

  // 1. Source intent
  const srcKey = String(lead.source || 'other').toLowerCase();
  const srcScore = SOURCE_WEIGHTS[srcKey] ?? 10;
  score += srcScore;
  if (srcScore >= 18) reasons.push(`High-intent source (${lead.source})`);

  // 2. Contact completeness (only award points for valid phone/email!)
  const { isValidPhone } = require('../../utils/validators');
  const hasValidPhone = Boolean(lead.phone) && isValidPhone(lead.phone);
  const hasValidEmail = Boolean(lead.email) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(lead.email).trim());
  if (hasValidPhone) score += 10;
  if (hasValidEmail) score += 6;
  if (lead.company || lead.companyName) score += 4;
  if (hasValidPhone && hasValidEmail) reasons.push('Valid phone + email available');
  else if (lead.phone && !hasValidPhone) reasons.push('Phone format invalid — needs verification');

  // 3. Stage momentum
  const statusKey = String(lead.status || 'new').toLowerCase();
  const stageScore = STAGE_WEIGHTS[statusKey] ?? 10;
  score += stageScore;
  if (stageScore >= 20) reasons.push(`Progressed stage (${lead.status})`);

  // 4. Budget / Deal Value signal
  const val = Number(lead.estimatedValue || lead.value || lead.budget || 0);
  if (val >= 100000) {
    score += 14;
    reasons.push(`High ticket value (₹${Math.round(val).toLocaleString('en-IN')})`);
  } else if (val >= 25000) {
    score += 9;
  } else if (val > 0) {
    score += 5;
  }

  // 5. Re-inquiry / engagement
  const reInquiries = Number(lead.reInquiryCount || 0);
  if (reInquiries > 0) {
    score += Math.min(12, reInquiries * 6);
    reasons.push(`Re-inquired ${reInquiries}×`);
  }

  // 6. Recency decay
  const lastTouch = new Date(lead.lastActivityDate || lead.updatedAt || lead.createdAt || Date.now());
  const ageDays = Math.max(0, Math.floor((Date.now() - lastTouch.getTime()) / 86400000));
  if (ageDays <= 1) {
    score += 10;
    reasons.push('Active in last 24h');
  } else if (ageDays <= 5) {
    score += 6;
  } else if (ageDays > 21) {
    score -= 10;
    reasons.push(`Stale (${ageDays}d without activity)`);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const tier = finalScore >= 70 ? 'hot' : finalScore >= 40 ? 'warm' : 'cold';
  const nextAction = tier === 'hot'
    ? 'Call immediately & share quotation/demo link'
    : tier === 'warm'
      ? 'Send WhatsApp case study & lock follow-up time'
      : 'Move to nurture drip or verify requirement';

  return {
    _id: lead._id,
    name: lead.name,
    phone: lead.phone || '',
    email: lead.email || '',
    source: lead.source || 'other',
    status: lead.status || 'new',
    estimatedValue: val,
    score: finalScore,
    tier,
    reasons: reasons.slice(0, 3),
    nextAction,
    ageDays,
  };
};

exports.getLeadScores = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const tierFilter = req.query.tier;

    const leads = await Lead.find({
      isDeleted: { $ne: true },
      status: { $nin: ['converted', 'lost'] },
      ...(companyId ? { tenantCompany: companyId } : {}),
    })
      .select('name phone email source status estimatedValue value budget company companyName reInquiryCount lastActivityDate updatedAt createdAt')
      .sort({ updatedAt: -1 })
      .limit(200)
      .lean();

    const scored = leads.map(scoreSingleLead).sort((a, b) => b.score - a.score);
    const filtered = tierFilter && ['hot', 'warm', 'cold'].includes(tierFilter)
      ? scored.filter((s) => s.tier === tierFilter)
      : scored;

    const summary = {
      total: scored.length,
      hot: scored.filter((s) => s.tier === 'hot').length,
      warm: scored.filter((s) => s.tier === 'warm').length,
      cold: scored.filter((s) => s.tier === 'cold').length,
      avgScore: scored.length ? Math.round(scored.reduce((acc, s) => acc + s.score, 0) / scored.length) : 0,
    };

    res.json({ success: true, leads: filtered, summary });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.askBusinessCopilot = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ success: false, message: 'Please enter a question' });
    }
    const q = question.toLowerCase();
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);

    const leadFilter = { isDeleted: { $ne: true }, ...(companyId ? { tenantCompany: companyId } : {}) };
    const invFilter = companyId ? { company: companyId } : {};

    if (/(revenue|collection|earning|paisa|income|kamai|sales\s*this\s*month|mahine)/.test(q)) {
      const [payAgg, invAgg] = await Promise.all([
        Payment.aggregate([
          { $match: { ...(companyId ? { company: companyId } : {}), status: 'completed', paidAt: { $gte: monthStart } } },
          { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]).catch(() => []),
        Invoice.aggregate([
          { $match: { ...invFilter, createdAt: { $gte: monthStart } } },
          { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
        ]).catch(() => []),
      ]);
      const collected = Math.round(payAgg?.[0]?.total || 0);
      const billed = Math.round(invAgg?.[0]?.total || 0);
      return res.json({
        success: true,
        answer: `Is mahine ₹${collected.toLocaleString('en-IN')} collect hua (${payAgg?.[0]?.count || 0} payments), aur total ₹${billed.toLocaleString('en-IN')} billed hua (${invAgg?.[0]?.count || 0} invoices).`,
        cards: [
          { label: 'Collected This Month', value: `₹${collected.toLocaleString('en-IN')}` },
          { label: 'Invoiced This Month', value: `₹${billed.toLocaleString('en-IN')}` },
        ],
        link: { label: 'Open Finance Reports', url: '/finance/reports' },
      });
    }

    if (/(overdue|pending\s*payment|due|baki|unpaid|udhar|invoice)/.test(q)) {
      const agg = await Invoice.aggregate([
        { $match: { ...invFilter, status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] } } },
        { $group: { _id: null, count: { $sum: 1 }, balance: { $sum: { $subtract: ['$total', { $ifNull: ['$amountPaid', 0] }] } } } },
      ]).catch(() => []);
      const count = agg?.[0]?.count || 0;
      const balance = Math.round(agg?.[0]?.balance || 0);
      return res.json({
        success: true,
        answer: `Abhi ${count} unpaid/pending invoices hain jinme total ₹${balance.toLocaleString('en-IN')} recover karna baki hai.`,
        cards: [
          { label: 'Unpaid Invoices', value: String(count) },
          { label: 'Total Pending', value: `₹${balance.toLocaleString('en-IN')}` },
        ],
        link: { label: 'Open Payment Recovery', url: '/finance/payment-recovery' },
      });
    }

    if (/(source|channel|kaha\s*se|best\s*lead|meta|indiamart|justdial)/.test(q)) {
      const sources = await Lead.aggregate([
        { $match: leadFilter },
        { $group: { _id: { $ifNull: ['$source', 'other'] }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
      ]);
      const top = sources[0];
      return res.json({
        success: true,
        answer: top
          ? `Sabse zyada leads "${top._id}" source se aayi hain (${top.count} leads). Top sources neeche diye gaye hain.`
          : 'Abhi koi lead source data available nahi hai.',
        cards: sources.map((s) => ({ label: String(s._id).toUpperCase(), value: `${s.count} leads` })),
        link: { label: 'Open Lead List', url: '/sales/leads' },
      });
    }

    if (/(follow|call|aaj|today)/.test(q)) {
      const [todayCount, overdueCount, visitCount] = await Promise.all([
        FollowUp.countDocuments({
          ...(companyId ? { company: companyId } : {}),
          status: { $in: ['pending', 'overdue'] },
          scheduledDate: { $gte: todayStart, $lte: todayEnd },
        }).catch(() => 0),
        FollowUp.countDocuments({
          ...(companyId ? { company: companyId } : {}),
          status: { $in: ['pending', 'overdue'] },
          scheduledDate: { $lt: todayStart },
        }).catch(() => 0),
        FieldVisit.countDocuments({
          ...(companyId ? { company: companyId } : {}),
          checkInAt: { $gte: todayStart },
        }).catch(() => 0),
      ]);
      return res.json({
        success: true,
        answer: `Aaj ${todayCount} follow-ups scheduled hain, ${overdueCount} overdue hain, aur aaj ${visitCount} field visits log hui hain.`,
        cards: [
          { label: 'Today Follow-ups', value: String(todayCount) },
          { label: 'Overdue Follow-ups', value: String(overdueCount) },
          { label: 'Field Visits Today', value: String(visitCount) },
        ],
        link: { label: 'Open Follow-ups', url: '/sales/followups' },
      });
    }

    // Default holistic hot-leads & pipeline summary
    const [openLeads, wonDeals, activeDeals] = await Promise.all([
      Lead.countDocuments({ ...leadFilter, status: { $nin: ['converted', 'lost'] } }),
      Deal.countDocuments({ ...(companyId ? { tenantCompany: companyId } : {}), $or: [{ status: 'won' }, { stage: 'closed-won' }] }).catch(() => 0),
      Deal.countDocuments({ ...(companyId ? { tenantCompany: companyId } : {}), status: { $nin: ['won', 'lost'] }, stage: { $nin: ['closed-won', 'closed-lost'] } }).catch(() => 0),
    ]);
    const recent = await Lead.find({ ...leadFilter, status: { $nin: ['converted', 'lost'] } }).limit(80).lean();
    const hotCount = recent.map(scoreSingleLead).filter((x) => x.tier === 'hot').length;

    res.json({
      success: true,
      answer: `Aapke workspace me ${openLeads} active leads hain (unme se ${hotCount} Hot leads turant follow-up ke liye ready hain), ${activeDeals} open deals, aur ${wonDeals} won deals hain.`,
      cards: [
        { label: 'Active Leads', value: String(openLeads) },
        { label: 'Hot Leads Ready', value: String(hotCount) },
        { label: 'Open Deals', value: String(activeDeals) },
      ],
      link: { label: 'View Lead Scores', url: '/sales/ai-copilot' },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.generateSmartDraft = async (req, res) => {
  try {
    const {
      purpose = 'follow_up',
      language = 'hinglish',
      leadName = 'Sir/Madam',
      companyName = req.user?.company?.name || 'our company',
      product = 'our solution',
      amount = '',
    } = req.body || {};

    const cleanAmt = amount ? `₹${Number(amount).toLocaleString('en-IN')}` : 'your quote amount';
    const drafts = {
      hinglish: {
        follow_up: `Namaste ${leadName} ji,\n\n${companyName} se follow-up kar raha hoon regarding ${product}. Kya aapko hamara proposal review karne ka time mila?\n\nAgar koi doubt ya customization chahiye to please batayein — aaj 10-min quick call kar sakte hain?`,
        whatsapp_intro: `Hi ${leadName} ji! 👋\n\nThank you for showing interest in *${product}* with *${companyName}*.\nMain aapka dedicated advisor hoon — bataiye aapko kis time baat karna convenient rahega?`,
        quotation_cover: `Namaste ${leadName} ji,\n\nAapki requirement ke according *${product}* ka detailed quotation share kar rahe hain (Estimate: *${cleanAmt}*).\n\nIsme full scope, timeline aur transparent pricing di gayi hai. Koi change ho to batayein!`,
        payment_reminder: `Namaste ${leadName} ji,\n\nFriendly reminder from *${companyName}*: aapka pending amount *${cleanAmt}* due hai. Kripya payment complete karke confirmation share kar dein. Dhanyavaad!`,
        cold_pitch: `Namaste ${leadName} ji,\n\nHum *${companyName}* me businesses ko *${product}* se growth aur time-saving achieve karne me help karte hain. Kya main aapko 2-minute demo link share karoon?`,
      },
      english: {
        follow_up: `Hi ${leadName},\n\nFollowing up from ${companyName} regarding ${product}. Have you had a chance to review our proposal?\n\nHappy to jump on a quick 10-minute call today to answer any questions.`,
        whatsapp_intro: `Hi ${leadName}! 👋\n\nThank you for reaching out to *${companyName}* about *${product}*.\nWhen would be a good time for a quick chat about your requirements?`,
        quotation_cover: `Dear ${leadName},\n\nPlease find attached our tailored quotation for *${product}* (${cleanAmt}).\n\nIt covers scope, delivery timeline, and support terms. Let us know if you would like any adjustments.`,
        payment_reminder: `Hi ${leadName},\n\nThis is a gentle reminder from *${companyName}* regarding your pending balance of *${cleanAmt}*. Kindly arrange the transfer at your convenience and share confirmation.`,
        cold_pitch: `Hi ${leadName},\n\nAt *${companyName}*, we help teams streamline operations and grow faster using *${product}*. Would you be open to a quick 5-minute walkthrough this week?`,
      },
    };

    const langPack = drafts[language === 'english' ? 'english' : 'hinglish'];
    const draft = langPack[purpose] || langPack.follow_up;

    res.json({ success: true, draft });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
