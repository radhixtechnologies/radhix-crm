const DndContact = require('../models/DndContact');
const KbArticle = require('../models/KbArticle');
const { sendMetaCloudMessage } = require('../services/whatsappService');

const STOP_WORDS = new Set([
  'the', 'is', 'in', 'at', 'of', 'a', 'an', 'to', 'for', 'and', 'or', 'on', 'with',
  'my', 'your', 'me', 'you', 'we', 'our', 'can', 'do', 'does', 'how', 'what', 'when',
  'where', 'please', 'hi', 'hello', 'hey', 'namaste', 'kya', 'hai', 'ka', 'ki', 'ke', 'ko',
]);

function normalizeTokens(text = '') {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

function shouldTriggerKbBot(message = '') {
  const trimmed = String(message || '').trim().toLowerCase();
  if (!trimmed) return false;
  if (trimmed.startsWith('/kb') || trimmed.startsWith('#faq') || trimmed.startsWith('help:')) return true;
  if (trimmed.includes('?')) return true;
  const triggerHints = ['price', 'pricing', 'cost', 'plan', 'refund', 'timing', 'hours', 'support', 'demo', 'gst', 'invoice', 'warranty', 'fee', 'fees', 'location', 'address'];
  return triggerHints.some((hint) => trimmed.includes(hint));
}

/**
 * Pure keyword + fuzzy overlap matcher for tenant KB articles.
 * Returns { article, score, matchedKeywords } or null.
 */
function matchKbArticle(message = '', articles = [], minScore = 2) {
  const raw = String(message || '').trim();
  const stripped = raw.replace(/^(\/kb|#faq|help:)\s*/i, '').trim();
  const queryTokens = normalizeTokens(stripped);
  if (!queryTokens.length || !Array.isArray(articles) || !articles.length) return null;

  let best = null;
  for (const article of articles) {
    if (article.isPublished === false) continue;
    const titleTokens = new Set(normalizeTokens(article.title || ''));
    const tagTokens = new Set((article.tags || []).flatMap((t) => normalizeTokens(t)));
    const catTokens = new Set(normalizeTokens(article.category || ''));
    const bodyTokens = new Set(normalizeTokens(`${article.summary || ''} ${article.content || ''}`));

    let score = 0;
    const matched = [];
    for (const q of queryTokens) {
      if (tagTokens.has(q)) {
        score += 3;
        matched.push(q);
      } else if (titleTokens.has(q)) {
        score += 2.5;
        matched.push(q);
      } else if (catTokens.has(q)) {
        score += 1.5;
        matched.push(q);
      } else if (bodyTokens.has(q)) {
        score += 1;
        matched.push(q);
      }
    }

    const titleLower = String(article.title || '').toLowerCase();
    if (stripped.length >= 4 && titleLower.includes(stripped.toLowerCase())) {
      score += 4;
    }

    if (score >= minScore && (!best || score > best.score)) {
      best = {
        article,
        score: Math.round(score * 100) / 100,
        matchedKeywords: [...new Set(matched)],
      };
    }
  }

  return best;
}

function formatKbReply(article) {
  const snippet = String(article.summary || article.content || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
  return `Auto-Answer (${article.title}): ${snippet}${snippet.length >= 320 ? '...' : ''}\n\nReply "AGENT" anytime to chat with our team.`;
}

async function tryAutoReplyFromKb({ tenantCompany, phone, textBody, persistFn }) {
  if (!tenantCompany || !phone || !shouldTriggerKbBot(textBody)) {
    return { replied: false, reason: 'skipped' };
  }

  const normalized = String(textBody || '').trim().toLowerCase();
  if (normalized === 'agent' || normalized === 'human') {
    return { replied: false, reason: 'handoff_requested' };
  }

  const digits = String(phone).replace(/\D/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  if (last10) {
    const isDnd = await DndContact.exists({
      company: tenantCompany,
      channel: { $in: ['all', 'whatsapp'] },
      phone: new RegExp(`${last10}$`),
    });
    if (isDnd) return { replied: false, reason: 'dnd_blocked' };
  }

  const articles = await KbArticle.find({
    company: tenantCompany,
    isPublished: true,
  })
    .select('title summary content category tags isPublished')
    .limit(100)
    .lean();

  const match = matchKbArticle(textBody, articles);
  if (!match) {
    return { replied: false, reason: 'no_match' };
  }

  const replyText = formatKbReply(match.article);
  let waMessageId = '';
  try {
    const sendResult = await sendMetaCloudMessage({ to: phone, body: replyText });
    waMessageId = sendResult?.messageId || '';
  } catch {
    // non-fatal when Meta credentials aren't configured yet
  }

  if (typeof persistFn === 'function') {
    await persistFn({
      tenantCompany,
      phone,
      contactName: 'KB Auto-Responder',
      direction: 'outbound',
      body: replyText,
      waMessageId,
      status: waMessageId ? 'sent' : 'queued',
    }).catch(() => {});
  }

  return {
    replied: true,
    articleId: match.article._id,
    articleTitle: match.article.title,
    score: match.score,
    replyText,
  };
}

module.exports = {
  normalizeTokens,
  shouldTriggerKbBot,
  matchKbArticle,
  formatKbReply,
  tryAutoReplyFromKb,
};
