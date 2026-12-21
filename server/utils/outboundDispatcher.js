const crypto = require('crypto');
const net = require('net');
const OutboundWebhook = require('../models/OutboundWebhook');
const IntegrationConnection = require('../models/IntegrationConnection');
const WebhookLog = require('../models/WebhookLog');
const { decryptSecret } = require('./secretCipher');

// SSRF protection: prevent outbound webhooks from hitting localhost, link-local, or private subnets
const isPrivateIp = (ip) => {
  if (!ip) return true;
  if (ip === '::1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
};

const validateSafeOutboundUrl = (rawUrl) => {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, reason: 'Invalid URL format' };
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return { ok: false, reason: 'Only HTTPS/HTTP URLs are allowed' };
  }
  const host = parsed.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { ok: false, reason: 'Local/internal hostnames are blocked' };
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    return { ok: false, reason: 'Private or loopback IP addresses are blocked' };
  }
  return { ok: true, url: parsed.toString() };
};

const signPayload = (secret, timestamp, rawBody) =>
  crypto.createHmac('sha256', String(secret || '')).update(`${timestamp}.${rawBody}`).digest('hex');

const safeFetch = async (url, options = {}, timeoutMs = 8000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const formatAlertText = (eventName, payload = {}) => {
  const title = payload.name || payload.title || payload.invoiceNumber || eventName;
  const parts = [`*[Radhix CRM] ${eventName}*`, `• ${title}`];
  if (payload.phone) parts.push(`• Phone: ${payload.phone}`);
  if (payload.email) parts.push(`• Email: ${payload.email}`);
  if (payload.source) parts.push(`• Source: ${payload.source}`);
  if (payload.amount || payload.value) parts.push(`• Amount: ₹${Number(payload.amount || payload.value).toLocaleString('en-IN')}`);
  return parts.join('\n');
};

const dispatchOutboundEvent = async (companyId, eventName, payload = {}) => {
  if (!companyId) return;
  try {
    const timestamp = new Date().toISOString();
    const rawBody = JSON.stringify({ event: eventName, timestamp, data: payload });

    // 1. Dispatch user-configured Outbound Webhooks (Zapier / Make / n8n / ERP)
    const webhooks = await OutboundWebhook.find({
      company: companyId,
      enabled: true,
      events: { $in: [eventName, '*'] },
    }).select('+signingSecretEncrypted');

    for (const wh of webhooks) {
      const check = validateSafeOutboundUrl(wh.url);
      if (!check.ok) continue;
      const secret = decryptSecret(wh.signingSecretEncrypted);
      const signature = secret ? `sha256=${signPayload(secret, timestamp, rawBody)}` : '';
      try {
        const resp = await safeFetch(check.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Radhix-Event': eventName,
            'X-Radhix-Timestamp': timestamp,
            ...(signature ? { 'X-Radhix-Signature': signature } : {}),
          },
          body: rawBody,
        });
        wh.lastTriggeredAt = new Date();
        wh.lastStatusCode = resp.status;
        if (resp.ok) {
          wh.successCount += 1;
          wh.lastError = '';
        } else {
          wh.failureCount += 1;
          wh.lastError = `HTTP ${resp.status}`;
        }
        await wh.save().catch(() => {});
        WebhookLog.create({
          company: companyId,
          provider: `outbound:${wh.name}`.slice(0, 40),
          direction: 'outbound',
          eventType: eventName,
          status: resp.ok ? 'success' : 'failed',
          statusCode: resp.status,
          payloadSummary: `${wh.url.slice(0, 120)}`,
        }).catch(() => {});
      } catch (err) {
        wh.lastTriggeredAt = new Date();
        wh.failureCount += 1;
        wh.lastError = String(err.message || 'Request failed').slice(0, 200);
        await wh.save().catch(() => {});
      }
    }

    // 2. Dispatch connected Slack / Discord / Teams / Google Sheets alerts
    const alertConns = await IntegrationConnection.find({
      company: companyId,
      enabled: true,
      provider: { $in: ['slack', 'discord', 'teams', 'google_sheets'] },
    }).select('+secretsEncrypted');

    const text = formatAlertText(eventName, payload);
    for (const conn of alertConns) {
      let secrets = {};
      try {
        secrets = JSON.parse(decryptSecret(conn.secretsEncrypted) || '{}');
      } catch {
        continue;
      }
      const urlCheck = validateSafeOutboundUrl(secrets.webhookUrl);
      if (!urlCheck.ok) continue;

      const bodyObj =
        conn.provider === 'discord'
          ? { content: text }
          : conn.provider === 'google_sheets'
            ? { event: eventName, timestamp, sheetName: conn.config?.sheetName || 'CRM Leads', ...payload }
            : { text };

      safeFetch(urlCheck.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
      }).catch(() => {});
    }
  } catch {
    // Non-fatal: outbound hooks must never break CRM lead/deal creation
  }
};

const testConnectorConnection = async (provider, config = {}, secrets = {}) => {
  if (['slack', 'discord', 'teams', 'google_sheets'].includes(provider)) {
    const check = validateSafeOutboundUrl(secrets.webhookUrl);
    if (!check.ok) return { ok: false, message: check.reason };
    const bodyObj =
      provider === 'discord'
        ? { content: '✅ Radhix CRM connected successfully! Test alert delivered.' }
        : provider === 'google_sheets'
          ? { event: 'test', timestamp: new Date().toISOString(), name: 'Radhix Test Lead', phone: '+91 00000 00000', sheetName: config.sheetName || 'CRM Leads' }
          : { text: '✅ Radhix CRM connected successfully! Test alert delivered.' };
    try {
      const resp = await safeFetch(check.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
      });
      return resp.ok
        ? { ok: true, message: `Test ping accepted (HTTP ${resp.status}).` }
        : { ok: false, message: `Endpoint returned HTTP ${resp.status}.` };
    } catch (err) {
      return { ok: false, message: `Could not reach URL: ${err.message}` };
    }
  }

  if (provider === 'openai' && secrets.apiKey) {
    try {
      const resp = await safeFetch('https://api.openai.com/v1/models', {
        headers: { Authorization: `Bearer ${secrets.apiKey}` },
      });
      return resp.ok
        ? { ok: true, message: 'OpenAI API key verified live!' }
        : { ok: false, message: `OpenAI rejected key (HTTP ${resp.status}).` };
    } catch (err) {
      return { ok: false, message: `OpenAI unreachable: ${err.message}` };
    }
  }

  if (provider === 'gemini' && secrets.apiKey) {
    try {
      const resp = await safeFetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(secrets.apiKey)}`);
      return resp.ok
        ? { ok: true, message: 'Google Gemini API key verified live!' }
        : { ok: false, message: `Gemini rejected key (HTTP ${resp.status}).` };
    } catch (err) {
      return { ok: false, message: `Gemini unreachable: ${err.message}` };
    }
  }

  if (provider === 'stripe' && secrets.secretKey) {
    try {
      const resp = await safeFetch('https://api.stripe.com/v1/balance', {
        headers: { Authorization: `Bearer ${secrets.secretKey}` },
      });
      return resp.ok
        ? { ok: true, message: 'Stripe API key verified live!' }
        : { ok: false, message: `Stripe rejected key (HTTP ${resp.status}).` };
    } catch (err) {
      return { ok: false, message: `Stripe unreachable: ${err.message}` };
    }
  }

  return {
    ok: true,
    message: 'Credentials encrypted & saved securely (ready for live traffic).',
  };
};

module.exports = {
  validateSafeOutboundUrl,
  signPayload,
  dispatchOutboundEvent,
  testConnectorConnection,
};
