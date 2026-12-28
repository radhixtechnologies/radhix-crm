const mongoose = require('mongoose');
const Survey = require('../models/Survey');
const Client = require('../models/Client');
const Invoice = require('../models/Invoice');
const Ticket = require('../models/Ticket');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const computeHealthScore = ({ overdueInvoices = 0, openTickets = 0, latestSurveyScore = null, surveyType = 'nps' }) => {
  let score = 85;
  score -= Math.min(40, overdueInvoices * 15);
  score -= Math.min(30, openTickets * 10);
  if (latestSurveyScore !== null && latestSurveyScore !== undefined) {
    const normalized = surveyType === 'csat' ? latestSurveyScore * 2 : latestSurveyScore;
    if (normalized >= 9) score += 15;
    else if (normalized >= 7) score += 5;
    else if (normalized <= 5) score -= 25;
    else score -= 10;
  }
  const bounded = Math.max(0, Math.min(100, Math.round(score)));
  const risk = bounded >= 75 ? 'healthy' : bounded >= 45 ? 'watch' : 'at_risk';
  return { score: bounded, risk };
};

const computeNpsSummary = (surveys = []) => {
  const submittedNps = surveys.filter((s) => s.status === 'submitted' && s.type === 'nps' && s.score !== null);
  const submittedCsat = surveys.filter((s) => s.status === 'submitted' && s.type === 'csat' && s.score !== null);

  let promoters = 0;
  let passives = 0;
  let detractors = 0;
  for (const s of submittedNps) {
    if (s.score >= 9) promoters += 1;
    else if (s.score >= 7) passives += 1;
    else detractors += 1;
  }
  const npsTotal = submittedNps.length;
  const npsScore = npsTotal > 0 ? Math.round(((promoters - detractors) / npsTotal) * 100) : 0;
  const csatAvg = submittedCsat.length > 0
    ? Math.round((submittedCsat.reduce((sum, s) => sum + Number(s.score || 0), 0) / submittedCsat.length) * 10) / 10
    : 0;

  return { npsScore, promoters, passives, detractors, npsResponses: npsTotal, csatAvg, csatResponses: submittedCsat.length };
};

exports.computeHealthScore = computeHealthScore;
exports.computeNpsSummary = computeNpsSummary;

exports.getOverview = async (req, res) => {
  try {
    const surveyScope = await applyTenantScope({}, req.user, 'default');
    const { getTenantCompanyId } = require('../utils/tenantHelper');
    const { getRoleSlug } = require('../middlewares/auth');
    const companyId = await getTenantCompanyId(req.user);
    const clientScope = getRoleSlug(req.user) === 'accountant' && companyId
      ? { tenantCompany: companyId }
      : await applyTenantScope({}, req.user, 'client');
    const invoiceScope = await applyTenantScope({}, req.user, 'default');
    const ticketScope = await applyTenantScope({}, req.user, 'default');

    const [surveys, clients, invoices, tickets] = await Promise.all([
      Survey.find(surveyScope).populate('client', 'name email').sort({ createdAt: -1 }).limit(200).lean(),
      Client.find(clientScope).select('name email company status totalRevenue').sort({ updatedAt: -1 }).limit(100).lean(),
      Invoice.find({ ...invoiceScope, status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] } })
        .select('client status dueDate total balanceDue')
        .lean(),
      Ticket.find({ ...ticketScope, status: { $nin: ['resolved', 'closed'] } })
        .select('client status priority')
        .lean(),
    ]);

    const now = Date.now();
    const health = clients.map((c) => {
      const cid = String(c._id);
      const overdueInvoices = invoices.filter((i) => String(i.client) === cid && i.dueDate && new Date(i.dueDate).getTime() < now).length;
      const openTickets = tickets.filter((t) => String(t.client) === cid).length;
      const latestSurvey = surveys.find((s) => s.status === 'submitted' && String(s.client?._id || s.client) === cid);
      const { score, risk } = computeHealthScore({
        overdueInvoices,
        openTickets,
        latestSurveyScore: latestSurvey ? latestSurvey.score : null,
        surveyType: latestSurvey?.type || 'nps',
      });
      return {
        clientId: c._id,
        name: c.name,
        email: c.email || '',
        company: c.company || '',
        overdueInvoices,
        openTickets,
        latestSurveyScore: latestSurvey?.score ?? null,
        healthScore: score,
        risk,
      };
    }).sort((a, b) => a.healthScore - b.healthScore);

    res.json({
      success: true,
      data: {
        summary: computeNpsSummary(surveys),
        atRiskCount: health.filter((h) => h.risk === 'at_risk').length,
        surveys,
        health,
        clients: clients.map((c) => ({ _id: c._id, name: c.name, email: c.email || '' })),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createSurvey = async (req, res) => {
  try {
    const { type = 'nps', clientId = null, recipientName, recipientEmail = '', recipientPhone = '', title = '' } = req.body || {};
    if (!recipientName || !String(recipientName).trim()) {
      return res.status(400).json({ success: false, message: 'Recipient name is required.' });
    }
    if (clientId && !mongoose.isValidObjectId(clientId)) {
      return res.status(400).json({ success: false, message: 'Invalid client id.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const survey = await Survey.create({
      company: companyId || null,
      type: type === 'csat' ? 'csat' : 'nps',
      client: clientId || null,
      recipientName: String(recipientName).trim(),
      recipientEmail: String(recipientEmail || '').trim(),
      recipientPhone: String(recipientPhone || '').trim(),
      title: String(title || (type === 'csat' ? 'How satisfied are you with our support?' : 'How likely are you to recommend us?')).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({
      success: true,
      message: `Survey link created for ${survey.recipientName}!`,
      data: survey,
      publicPath: `/feedback/${survey.token}`,
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteSurvey = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid survey id.' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await Survey.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Survey not found.' });
    res.json({ success: true, message: 'Survey deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Public survey endpoints (mounted before protect)
exports.getPublicSurvey = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const survey = await Survey.findOne({ token }).select('type title recipientName status score comment submittedAt').lean();
    if (!survey) return res.status(404).json({ success: false, message: 'Survey link not found or expired.' });
    res.json({ success: true, data: survey });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.submitPublicSurvey = async (req, res) => {
  try {
    const token = String(req.params.token || '').trim();
    const survey = await Survey.findOne({ token });
    if (!survey) return res.status(404).json({ success: false, message: 'Survey link not found.' });
    if (survey.status === 'submitted') {
      return res.status(409).json({ success: false, message: 'Feedback already submitted. Thank you!' });
    }
    const maxScore = survey.type === 'csat' ? 5 : 10;
    const minScore = survey.type === 'csat' ? 1 : 0;
    const rawScore = Number(req.body?.score);
    if (!Number.isFinite(rawScore) || rawScore < minScore || rawScore > maxScore) {
      return res.status(400).json({ success: false, message: `Please select a score between ${minScore} and ${maxScore}.` });
    }
    survey.score = Math.round(rawScore);
    survey.comment = String(req.body?.comment || '').trim().slice(0, 2000);
    survey.status = 'submitted';
    survey.submittedAt = new Date();
    await survey.save();
    res.json({ success: true, message: 'Thank you for sharing your feedback!', data: { score: survey.score, status: survey.status } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
