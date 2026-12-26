const mongoose = require('mongoose');
const CannedReply = require('../models/CannedReply');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');

const analyzeCallTranscript = (rawText = '') => {
  const text = String(rawText || '').trim();
  const lower = text.toLowerCase();

  const positiveWords = ['interested', 'ready', 'confirmed', 'great', 'haan', 'haanji', 'book', 'demo', 'payment', 'approve', 'good', 'yes', 'done', 'deal'];
  const negativeWords = ['expensive', 'cancel', 'refund', 'angry', 'busy', 'nahi', 'not interested', 'complaint', 'bad', 'delay', 'problem', 'issue'];

  let pos = 0;
  let neg = 0;
  for (const w of positiveWords) if (lower.includes(w)) pos += 1;
  for (const w of negativeWords) if (lower.includes(w)) neg += 1;
  const sentiment = pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral';

  const sentences = text.split(/[.!?\n]+/).map((s) => s.trim()).filter((s) => s.length > 6);
  const summary = sentences.slice(0, 2).join('. ') || text.slice(0, 180);

  const actionItems = [];
  if (/quote|quotation|price|pricing|proposal|rate/.test(lower)) actionItems.push('Send quotation / pricing breakdown');
  if (/demo|meeting|zoom|meet|call back|callback|kal|tomorrow/.test(lower)) actionItems.push('Schedule demo / callback meeting');
  if (/whatsapp|pdf|brochure|details|mail|email/.test(lower)) actionItems.push('Share brochure / details on WhatsApp or Email');
  if (/payment|invoice|upi|advance/.test(lower)) actionItems.push('Follow up on payment / send GST invoice');
  if (/issue|complaint|bug|refund|support/.test(lower)) actionItems.push('Create priority support ticket & resolve issue');
  if (!actionItems.length) actionItems.push('Log outcome and set next follow-up reminder');

  const budgetMatch = text.match(/(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/i);
  const nextFollowUpDays = /urgent|today|aaj|asap/.test(lower) ? 0 : /kal|tomorrow|next day/.test(lower) ? 1 : /week|hafte|monday/.test(lower) ? 7 : 2;
  const suggestedFollowUpDate = new Date(Date.now() + nextFollowUpDays * 86400000).toISOString().slice(0, 10);

  return {
    engine: process.env.OPENAI_API_KEY ? 'hybrid-ready' : 'local-rules',
    sentiment,
    summary,
    actionItems,
    detectedBudget: budgetMatch ? budgetMatch[1] : null,
    suggestedFollowUpDate,
  };
};

exports.analyzeCallTranscript = analyzeCallTranscript;

exports.listCannedReplies = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    if (req.query.channel && req.query.channel !== 'all') {
      scope.channel = { $in: ['all', String(req.query.channel)] };
    }
    const items = await CannedReply.find(scope).sort({ updatedAt: -1 }).lean();
    res.json({ success: true, data: items });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createCannedReply = async (req, res) => {
  try {
    const { title, shortcut = '', channel = 'all', body } = req.body || {};
    if (!title || !body) {
      return res.status(400).json({ success: false, message: 'Title and reply text are required.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await CannedReply.create({
      company: companyId || null,
      title: String(title).trim(),
      shortcut: String(shortcut).trim().toLowerCase(),
      channel: ['all', 'whatsapp', 'email', 'ticket'].includes(channel) ? channel : 'all',
      body: String(body).trim(),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `Quick reply "${doc.title}" saved!`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteCannedReply = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await CannedReply.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Quick reply not found.' });
    res.json({ success: true, message: 'Quick reply deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.summarizeCall = async (req, res) => {
  try {
    const transcript = String(req.body?.transcript || '').trim();
    if (transcript.length < 10) {
      return res.status(400).json({ success: false, message: 'Paste at least 10 characters of call notes or transcript.' });
    }
    const analysis = analyzeCallTranscript(transcript);
    res.json({ success: true, data: analysis });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
