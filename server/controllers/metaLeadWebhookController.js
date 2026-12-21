const crypto = require('crypto');
const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const WebhookLog = require('../models/WebhookLog');

const FIELD_ALIASES = {
  email: ['email', 'e-mail', 'email_address', 'work_email'],
  firstName: ['first_name', 'firstname'],
  lastName: ['last_name', 'lastname'],
  fullName: ['full_name', 'fullname', 'name'],
  phone: ['phone_number', 'phone', 'mobile_number', 'mobile', 'whatsapp_number', 'contact_number'],
  company: ['company_name', 'company', 'business_name', 'organization', 'org_name'],
  industry: ['industry', 'sector'],
};

const STANDARD_FIELD_NAMES = new Set(Object.values(FIELD_ALIASES).flat());

const getFieldValue = (fields, names) => {
  const field = fields.find((item) => names.includes(item.name?.toLowerCase()));
  const value = field?.values?.[0];
  return value === undefined || value === null ? '' : String(value).trim();
};

const cleanMetaPhone = (rawPhone) => {
  if (!rawPhone) return '';
  return String(rawPhone).replace(/^p:\s*/i, '').trim();
};

const formatQuestionLabel = (rawName = '') => {
  const cleaned = String(rawName).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Response';
};

const formatFieldAnswer = (values = []) => {
  if (!Array.isArray(values)) return '';
  return values
    .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
    .map((v) => {
      const str = String(v).trim();
      if (str.includes('_') && !str.includes(' ') && !str.includes('@') && !str.includes('://')) {
        return str.replace(/_/g, ' ');
      }
      return str;
    })
    .join(', ');
};

const buildMetaFormNotes = (fields = []) => {
  const lines = [];
  for (const field of fields) {
    const key = field?.name?.toLowerCase();
    if (!key || STANDARD_FIELD_NAMES.has(key)) continue;
    const answer = formatFieldAnswer(field.values);
    if (!answer) continue;
    lines.push(`• ${formatQuestionLabel(field.name)}: ${answer}`);
  }
  if (lines.length === 0) return [];
  return [{
    content: `Meta Instant Form Responses:\n${lines.join('\n')}`,
    addedBy: null,
  }];
};

const triggerLeadAutomations = (lead, label = 'Meta lead') => {
  try {
    const { executeWorkflowEngine } = require('./workflowController');
    executeWorkflowEngine('lead_created', lead).catch((err) =>
      console.warn(`Workflow execution warning for ${label}:`, err.message)
    );
    const { sendLeadWelcomeGreeting } = require('../services/whatsappService');
    sendLeadWelcomeGreeting(lead).catch((err) =>
      console.warn(`WhatsApp welcome greeting warning for ${label}:`, err.message)
    );
  } catch (wfErr) {
    console.warn(`Workflow engine warning for ${label}:`, wfErr.message);
  }
};

const verifyWebhook = (req, res) => {
  const verifyToken = process.env.META_VERIFY_TOKEN || '';

  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  if (mode === 'subscribe' && verifyToken && token === verifyToken && challenge) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
};

const hasValidSignature = (rawBody, signatureHeader) => {
  const appSecret = process.env.META_APP_SECRET;
  if (!appSecret || !Buffer.isBuffer(rawBody) || !signatureHeader?.startsWith('sha256=')) return false;

  const received = Buffer.from(signatureHeader.slice(7), 'hex');
  const expected = crypto.createHmac('sha256', appSecret).update(rawBody).digest();
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

const fetchMetaLead = async (leadId) => {
  const accessToken = process.env.META_PAGE_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error('META_PAGE_ACCESS_TOKEN is not configured');
  }

  const version = process.env.META_GRAPH_API_VERSION || 'v23.0';
  const url = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(leadId)}`);
  url.searchParams.set('fields', 'id,created_time,field_data,form_id,campaign_id,campaign_name,ad_id,ad_name,adset_id,adset_name,platform');
  url.searchParams.set('access_token', accessToken);

  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  const data = await response.json();
  if (!response.ok) {
    const err = new Error(data.error?.message || 'Meta Graph API lead lookup failed');
    err.statusCode = response.status;
    throw err;
  }
  return data;
};

const resolveTenantCompanyId = async () => {
  const Company = require('../models/Company');
  const configured = String(process.env.META_COMPANY_ID || '').trim();
  if (configured) {
    if (!mongoose.isValidObjectId(configured)) {
      throw new Error('META_COMPANY_ID is not a valid ObjectId');
    }
    const company = await Company.findById(configured).select('_id').lean();
    if (!company) {
      throw new Error('Configured META_COMPANY_ID company was not found');
    }
    return company._id;
  }
  const firstCompany = await Company.findOne().sort({ createdAt: 1 }).select('_id').lean();
  if (!firstCompany) {
    throw new Error('No tenant company found to receive Meta lead');
  }
  return firstCompany._id;
};

const saveMetaLead = async (event, pageId) => {
  const rawLeadId = event?.leadgen_id !== undefined && event?.leadgen_id !== null ? String(event.leadgen_id).trim() : '';
  const isTestLead = !rawLeadId || rawLeadId === '444444444444' || rawLeadId === 'test_lead_id';
  const effectiveLeadId = isTestLead ? `test_${rawLeadId || 'sample'}_${Date.now()}` : rawLeadId;
  if (!isTestLead && (await Lead.exists({ metaLeadId: effectiveLeadId }))) return false;

  const tenantCompany = await resolveTenantCompanyId();

  if (isTestLead) {
    const testLead = await Lead.create({
      name: `Meta Ads Test Lead (${new Date().toLocaleTimeString('en-IN')})`,
      email: 'meta.test.lead@radhix.com',
      phone: '+91 98765 43210',
      company: 'Radhix Meta Ads (Sample)',
      source: 'meta',
      tenantCompany,
      metaLeadId: effectiveLeadId,
      metaAttribution: {
        pageId: String(pageId || event.page_id || ''),
        formId: event.form_id || 'test_form',
        adId: event.ad_id || 'test_ad',
        adName: 'Sample Test Ad',
        platform: event.platform || 'facebook',
      },
      notes: [{ content: 'Sample lead created from Meta Webhook Test Ping.', addedBy: null }],
    });

    triggerLeadAutomations(testLead, 'Meta test lead');
    return true;
  }

  // Do NOT swallow Graph API lookup errors and poison metaLeadId with a blank shell lead.
  const metaLead = await fetchMetaLead(effectiveLeadId);

  const fields = Array.isArray(metaLead.field_data) ? metaLead.field_data : [];
  const email = getFieldValue(fields, FIELD_ALIASES.email).toLowerCase();
  const firstName = getFieldValue(fields, FIELD_ALIASES.firstName);
  const lastName = getFieldValue(fields, FIELD_ALIASES.lastName);
  const name = getFieldValue(fields, FIELD_ALIASES.fullName) || `${firstName} ${lastName}`.trim();
  const phone = cleanMetaPhone(getFieldValue(fields, FIELD_ALIASES.phone));
  const company = getFieldValue(fields, FIELD_ALIASES.company);
  const industry = getFieldValue(fields, FIELD_ALIASES.industry);
  const notes = buildMetaFormNotes(fields);
  const { intakeLeadWithRouting } = require('../utils/leadIntake');

  let intakeResult;
  try {
    intakeResult = await intakeLeadWithRouting({
      leadFields: {
        name: name || email || phone || `Meta Lead #${effectiveLeadId.slice(-6)}`,
        email: email || '',
        phone: phone || '',
        company: company || '',
        industry: industry || '',
        source: 'meta',
        tenantCompany,
        metaLeadId: effectiveLeadId,
        metaAttribution: {
          pageId: String(pageId || event.page_id || ''),
          formId: metaLead.form_id || event.form_id,
          campaignId: metaLead.campaign_id || event.campaign_id,
          campaignName: metaLead.campaign_name || event.campaign_name,
          adId: metaLead.ad_id || event.ad_id,
          adName: metaLead.ad_name || event.ad_name,
          adsetId: metaLead.adset_id || event.adset_id,
          adsetName: metaLead.adset_name || event.adset_name,
          platform: metaLead.platform || event.platform,
        },
        ...(notes.length > 0 ? { notes } : {}),
      },
      companyId: tenantCompany,
      sourceLabel: 'Meta Ads',
      summaryNote: notes.map((n) => n.content).join(' | '),
    });
  } catch (err) {
    if (err?.code === 11000) {
      return false;
    }
    throw err;
  }

  const { isDuplicate, lead: newLead } = intakeResult;

  if (!isDuplicate) {
    triggerLeadAutomations(newLead, 'Meta lead');

    if (newLead.phone) {
      const { getEffectiveAiConfig, initiateAiCallForLead } = require('../services/aiCallingService');
      getEffectiveAiConfig({ companyId: newLead.tenantCompany })
        .then((aiCfg) => {
          if (aiCfg?.enabled && aiCfg?.autoCallNewLeads) {
            return initiateAiCallForLead({ lead: newLead, companyId: newLead.tenantCompany });
          }
          return null;
        })
        .catch((aiErr) => {
          console.warn('Auto AI Call trigger skipped/failed:', aiErr.message);
        });
    }
  }

  return !isDuplicate;
};

const receiveWebhook = async (req, res) => {
  if (process.env.META_ALLOW_UNSIGNED !== 'true') {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : req.rawBody;
    if (!process.env.META_APP_SECRET || !hasValidSignature(rawBody, req.get('x-hub-signature-256'))) {
      console.warn('Meta webhook signature validation failed');
      return res.sendStatus(401);
    }
  }

  let payload;
  try {
    payload = typeof req.body === 'object' && !Buffer.isBuffer(req.body)
      ? req.body
      : JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, message: 'Invalid webhook payload' });
  }

  try {
    if (payload.sample?.field === 'leadgen') {
      const sampleValue = payload.sample.value || {};
      await saveMetaLead(sampleValue, sampleValue.page_id);
      return res.status(200).json({ success: true, message: 'Sample lead accepted' });
    }

    if (payload.object !== 'page' && !Array.isArray(payload.entry)) {
      return res.sendStatus(200);
    }

    let imported = 0;
    const configuredPageId = process.env.META_PAGE_ID ? String(process.env.META_PAGE_ID).trim() : '';
    for (const entry of payload.entry || []) {
      const entryId = entry?.id !== undefined && entry?.id !== null ? String(entry.id).trim() : '';
      if (configuredPageId && entryId !== configuredPageId) {
        console.warn(`[Meta Webhook] Skipping entry for page ${entryId || 'unknown'}; configured META_PAGE_ID is ${configuredPageId}`);
        continue;
      }
      for (const change of entry.changes || []) {
        if (change.field !== 'leadgen' || !change.value?.leadgen_id) continue;
        if (await saveMetaLead(change.value, entryId)) imported += 1;
      }
    }
    WebhookLog.create({
      provider: 'meta-ads',
      direction: 'inbound',
      eventType: 'leadgen',
      status: imported > 0 ? 'success' : 'ignored',
      statusCode: 200,
      payloadSummary: `Imported ${imported} lead(s) from Meta payload`,
    }).catch(() => {});
    return res.status(200).json({ success: true, imported });
  } catch (error) {
    console.error('Meta lead webhook processing failed:', error.message);
    WebhookLog.create({
      provider: 'meta-ads',
      direction: 'inbound',
      eventType: 'leadgen',
      status: 'failed',
      statusCode: 502,
      errorMessage: String(error.message || 'Import failed').slice(0, 300),
      payloadSummary: 'Meta leadgen processing error',
    }).catch(() => {});
    return res.status(502).json({ success: false, message: 'Meta lead could not be imported' });
  }
};

module.exports = { verifyWebhook, receiveWebhook, fetchMetaLead, resolveTenantCompanyId };
