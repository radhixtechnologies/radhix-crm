const crypto = require('crypto');
const mongoose = require('mongoose');
const IntegrationConnection = require('../models/IntegrationConnection');
const OutboundWebhook = require('../models/OutboundWebhook');
const WebhookLog = require('../models/WebhookLog');
const { INTEGRATION_CATALOG, getCatalogItem } = require('../utils/integrationCatalog');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { encryptSecret, decryptSecret } = require('../utils/secretCipher');
const { validateSafeOutboundUrl, signPayload, testConnectorConnection } = require('../utils/outboundDispatcher');
const { intakeLeadWithRouting } = require('../utils/leadIntake');
const { emitTenantEvent } = require('../utils/realtimeHub');

const hashSecret = (s) => crypto.createHash('sha256').update(String(s || '')).digest('hex');

const resolveCompanyId = async (req) => {
  const cid = await getTenantCompanyId(req.user);
  if (cid) return cid;
  const Company = require('../models/Company');
  const first = await Company.findOne().sort({ createdAt: 1 }).select('_id').lean();
  return first?._id?.toString() || null;
};

exports.getMarketplace = async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    const baseUrl = process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;

    const [connections, webhooks] = companyId
      ? await Promise.all([
          IntegrationConnection.find({ company: companyId }).lean(),
          OutboundWebhook.find({ company: companyId }).sort({ createdAt: -1 }).lean(),
        ])
      : [[], []];

    const connMap = new Map(connections.map((c) => [c.provider, c]));
    const items = INTEGRATION_CATALOG.map((cat) => {
      const saved = connMap.get(cat.id) || null;
      return {
        ...cat,
        status: saved?.enabled ? 'connected' : saved ? 'configured' : 'not_connected',
        enabled: Boolean(saved?.enabled),
        config: saved?.config || {},
        configuredSecretKeys: saved?.configuredSecretKeys || [],
        inboundSecretPrefix: saved?.inboundSecretPrefix || '',
        inboundWebhookUrl: cat.mode === 'inbound' && companyId
          ? `${baseUrl.replace(/\/$/, '')}/api/webhooks/connector/${cat.id}?companyId=${companyId}`
          : '',
        lastTestedAt: saved?.lastTestedAt || null,
        lastTestStatus: saved?.lastTestStatus || 'never',
        lastTestMessage: saved?.lastTestMessage || '',
      };
    });

    res.json({
      success: true,
      companyId,
      catalog: items,
      outboundWebhooks: webhooks,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.saveConnector = async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const spec = getCatalogItem(provider);
    if (!spec) return res.status(404).json({ success: false, message: 'Unknown integration provider' });

    const companyId = await resolveCompanyId(req);
    if (!companyId) return res.status(400).json({ success: false, message: 'Workspace required' });

    const existing = await IntegrationConnection.findOne({ company: companyId, provider }).select('+secretsEncrypted +inboundSecretHash');
    let secrets = {};
    if (existing?.secretsEncrypted) {
      try {
        secrets = JSON.parse(decryptSecret(existing.secretsEncrypted) || '{}');
      } catch {
        secrets = {};
      }
    }

    const rawConfig = req.body?.config && typeof req.body.config === 'object' ? req.body.config : {};
    const rawSecrets = req.body?.secrets && typeof req.body.secrets === 'object' ? req.body.secrets : {};

    const nextConfig = { ...(existing?.config || {}) };
    for (const f of spec.fields) {
      if (f.type === 'config' && rawConfig[f.key] !== undefined) {
        nextConfig[f.key] = String(rawConfig[f.key] || '').trim().slice(0, 300);
      }
      if (f.type === 'secret' && rawSecrets[f.key] && !String(rawSecrets[f.key]).includes('••••')) {
        const val = String(rawSecrets[f.key]).trim();
        if (f.key === 'webhookUrl') {
          const check = validateSafeOutboundUrl(val);
          if (!check.ok) return res.status(400).json({ success: false, message: check.reason });
          secrets[f.key] = check.url;
        } else {
          secrets[f.key] = val.slice(0, 600);
        }
      }
    }

    let generatedInboundSecret = '';
    let inboundHash = existing?.inboundSecretHash || '';
    let inboundPrefix = existing?.inboundSecretPrefix || '';
    if (spec.mode === 'inbound' && (!inboundHash || req.body?.rotateInboundSecret)) {
      generatedInboundSecret = `rxh_${crypto.randomBytes(18).toString('hex')}`;
      inboundHash = hashSecret(generatedInboundSecret);
      inboundPrefix = generatedInboundSecret.slice(0, 10);
    }

    const configuredSecretKeys = Object.keys(secrets).filter((k) => Boolean(secrets[k]));
    const doc = await IntegrationConnection.findOneAndUpdate(
      { company: companyId, provider },
      {
        $set: {
          enabled: req.body?.enabled !== false,
          config: nextConfig,
          secretsEncrypted: encryptSecret(JSON.stringify(secrets)),
          configuredSecretKeys,
          inboundSecretHash: inboundHash,
          inboundSecretPrefix: inboundPrefix,
          updatedBy: req.user._id,
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.json({
      success: true,
      connection: {
        provider: doc.provider,
        enabled: doc.enabled,
        config: doc.config,
        configuredSecretKeys: doc.configuredSecretKeys,
        inboundSecretPrefix: doc.inboundSecretPrefix,
      },
      ...(generatedInboundSecret ? { inboundSecretOnce: generatedInboundSecret } : {}),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.testConnector = async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const companyId = await resolveCompanyId(req);
    const conn = await IntegrationConnection.findOne({ company: companyId, provider }).select('+secretsEncrypted');
    if (!conn) return res.status(404).json({ success: false, message: 'Save credentials first before testing.' });

    let secrets = {};
    try {
      secrets = JSON.parse(decryptSecret(conn.secretsEncrypted) || '{}');
    } catch {
      secrets = {};
    }

    const result = await testConnectorConnection(provider, conn.config || {}, secrets);
    conn.lastTestedAt = new Date();
    conn.lastTestStatus = result.ok ? 'ok' : 'error';
    conn.lastTestMessage = String(result.message || '').slice(0, 300);
    await conn.save();

    res.json({ success: result.ok, message: result.message, status: conn.lastTestStatus });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.deleteConnector = async (req, res) => {
  try {
    const provider = String(req.params.provider || '').toLowerCase();
    const companyId = await resolveCompanyId(req);
    await IntegrationConnection.deleteOne({ company: companyId, provider });
    res.json({ success: true, message: 'Connector disconnected and secrets erased.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Outbound Webhooks CRUD (Zapier / Make / n8n / ERP)
exports.createOutboundWebhook = async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    const { name, url, events = ['lead.created', 'deal.won', 'invoice.paid'] } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ success: false, message: 'Webhook name is required.' });
    const check = validateSafeOutboundUrl(url);
    if (!check.ok) return res.status(400).json({ success: false, message: check.reason });

    const signingSecret = `whsec_${crypto.randomBytes(20).toString('hex')}`;
    const doc = await OutboundWebhook.create({
      company: companyId,
      name: String(name).trim().slice(0, 100),
      url: check.url,
      events: Array.isArray(events) && events.length ? events : ['lead.created'],
      signingSecretEncrypted: encryptSecret(signingSecret),
      secretPrefix: signingSecret.slice(0, 12),
      enabled: true,
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      webhook: {
        _id: doc._id,
        name: doc.name,
        url: doc.url,
        events: doc.events,
        secretPrefix: doc.secretPrefix,
        enabled: doc.enabled,
      },
      signingSecretOnce: signingSecret,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.testOutboundWebhook = async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    const wh = await OutboundWebhook.findOne({ _id: req.params.id, company: companyId }).select('+signingSecretEncrypted');
    if (!wh) return res.status(404).json({ success: false, message: 'Webhook not found' });

    const check = validateSafeOutboundUrl(wh.url);
    if (!check.ok) return res.status(400).json({ success: false, message: check.reason });

    const timestamp = new Date().toISOString();
    const rawBody = JSON.stringify({
      event: 'test.ping',
      timestamp,
      data: { message: 'Radhix CRM test webhook event', webhookName: wh.name },
    });
    const secret = decryptSecret(wh.signingSecretEncrypted);
    const sig = secret ? `sha256=${signPayload(secret, timestamp, rawBody)}` : '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    let resp;
    try {
      resp = await fetch(check.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Radhix-Event': 'test.ping',
          'X-Radhix-Timestamp': timestamp,
          ...(sig ? { 'X-Radhix-Signature': sig } : {}),
        },
        body: rawBody,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    wh.lastTriggeredAt = new Date();
    wh.lastStatusCode = resp.status;
    wh.lastError = resp.ok ? '' : `HTTP ${resp.status}`;
    await wh.save();

    res.json({ success: resp.ok, message: `Endpoint responded with HTTP ${resp.status}` });
  } catch (error) {
    res.status(500).json({ success: false, message: `Delivery failed: ${error.message}` });
  }
};

exports.deleteOutboundWebhook = async (req, res) => {
  try {
    const companyId = await resolveCompanyId(req);
    await OutboundWebhook.deleteOne({ _id: req.params.id, company: companyId });
    res.json({ success: true, message: 'Outbound webhook deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Universal Inbound Webhook for Marketplace Connectors (Google Ads, 99acres, Shopify, Exotel, Twilio, Stripe, etc.)
exports.receiveConnectorWebhook = async (req, res) => {
  try {
    const provider = String(req.params.provider || 'custom').toLowerCase();
    const companyId = String(req.query.companyId || '').trim();
    const providedSecret = String(req.query.secret || req.get('x-connector-secret') || '').trim();

    if (!mongoose.isValidObjectId(companyId) || !providedSecret) {
      return res.status(401).json({ success: false, message: 'Valid companyId and connector secret required.' });
    }

    const conn = await IntegrationConnection.findOne({ company: companyId, provider, enabled: true }).select('+inboundSecretHash');
    if (!conn || !conn.inboundSecretHash) {
      return res.status(401).json({ success: false, message: 'Connector is not active or secret is missing.' });
    }

    const a = Buffer.from(hashSecret(providedSecret), 'utf8');
    const b = Buffer.from(conn.inboundSecretHash, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ success: false, message: 'Invalid connector secret.' });
    }

    const p = { ...(req.query || {}), ...(req.body && typeof req.body === 'object' ? req.body : {}) };
    delete p.secret;
    delete p.companyId;

    const name = p.name || p.full_name || p.customer_name || p.customer?.first_name || p.caller_name || p.From || `${provider.toUpperCase()} Lead`;
    const phone = p.phone || p.mobile || p.phone_number || p.CallFrom || p.From || p.customer?.phone || '';
    const email = p.email || p.customer?.email || '';
    const companyName = p.company || p.company_name || p.organization || '';
    const summary = p.message || p.notes || p.order_number || p.event || '';

    const result = await intakeLeadWithRouting({
      companyId,
      sourceLabel: provider.toUpperCase(),
      summaryNote: String(summary || '').slice(0, 400),
      leadFields: {
        name: String(name).slice(0, 140),
        phone: String(phone).slice(0, 40),
        email: String(email).slice(0, 160),
        company: String(companyName).slice(0, 140),
        source: 'webhook',
        status: 'new',
        notes: [{ content: `[${provider.toUpperCase()}] ${String(summary || 'Inbound webhook received').slice(0, 500)}`, addedBy: null }],
      },
    });

    WebhookLog.create({
      company: companyId,
      provider,
      direction: 'inbound',
      eventType: 'connector_push',
      status: 'success',
      statusCode: 201,
      payloadSummary: `${name} (${phone || email})`.slice(0, 200),
    }).catch(() => {});

    emitTenantEvent(companyId, 'lead.created', {
      title: `New ${provider.toUpperCase()} Lead: ${String(name).slice(0, 60)}`,
      subtitle: phone || email || 'Connector Webhook',
      actionUrl: result?.lead?._id ? `/sales/leads/${result.lead._id}` : '/sales/leads',
    });

    res.status(201).json({ success: true, leadId: result?.lead?._id, isDuplicate: Boolean(result?.isDuplicate) });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Connector webhook error' });
  }
};

// Public OpenAPI 3.0.3 Specification
exports.getOpenApiSpec = (req, res) => {
  const baseUrl = process.env.API_PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  res.json({
    openapi: '3.0.3',
    info: {
      title: 'Radhix CRM Developer API',
      version: '1.0.0',
      description: 'Public REST API & Signed Webhook specifications for Radhix CRM Multi-Tenant SaaS.',
    },
    servers: [{ url: `${baseUrl.replace(/\/$/, '')}/api` }],
    paths: {
      '/health': {
        get: { summary: 'API Health Probe', responses: { 200: { description: 'OK' } } },
      },
      '/ready': {
        get: { summary: 'Database Readiness Probe', responses: { 200: { description: 'MongoDB Ready' } } },
      },
      '/integrations/v1/leads': {
        post: {
          summary: 'Create Lead via Workspace API Key',
          description: 'Send x-api-key header from Settings → SMTP, API & Backups.',
          responses: { 201: { description: 'Lead Created' }, 401: { description: 'Invalid API key' } },
        },
      },
      '/webhooks/connector/{provider}': {
        post: {
          summary: 'Universal Marketplace Connector Inbound Webhook',
          description: 'Supports Google Ads, LinkedIn, 99acres, MagicBricks, Shopify, Exotel, Twilio, Knowlarity, Stripe, Cashfree & Instagram DM.',
          parameters: [
            { name: 'provider', in: 'path', required: true, schema: { type: 'string' } },
            { name: 'companyId', in: 'query', required: true, schema: { type: 'string' } },
            { name: 'secret', in: 'query', required: false, schema: { type: 'string' } },
          ],
          responses: { 201: { description: 'Accepted' }, 401: { description: 'Unauthorized' } },
        },
      },
      '/public/widget/{companyId}/lead': {
        post: {
          summary: 'Embeddable Website Bubble Lead Intake',
          parameters: [{ name: 'companyId', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 201: { description: 'Lead Captured' } },
        },
      },
      '/public/freelancer-form/{code}': {
        post: {
          summary: 'Public Freelancer Referral Capture',
          parameters: [{ name: 'code', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { 201: { description: 'Lead Attributed' } },
        },
      },
    },
  });
};
