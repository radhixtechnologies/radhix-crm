const Lead = require('../../models/Lead');
const Company = require('../../models/Company');
const Employee = require('../../models/Employee');
const WebhookLog = require('../../models/WebhookLog');
const { executeWorkflowEngine } = require('../workflowController');
const { getTenantCompanyId } = require('../../utils/tenantHelper');
const { ingestMetaLeadObject, resolveTenantCompanyId } = require('../metaLeadWebhookController');

const isAdminLike = (user) => {
  const role = typeof user?.role === 'object' ? user.role?.slug : user?.role;
  return ['super_admin', 'admin', 'sales_manager'].includes(String(role || '').toLowerCase());
};

const graphGetJson = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  const json = await res.json();
  if (!res.ok) {
    const err = new Error(json?.error?.message || `Graph API HTTP ${res.status}`);
    err.statusCode = res.status;
    err.metaErrorCode = json?.error?.code;
    throw err;
  }
  return json;
};

// @desc    Get Meta Webhook & Integration Configuration
// @route   GET /api/sales/meta-integration/config
// @access  Private
exports.getMetaConfig = async (req, res) => {
  try {
    const publicBase = String(process.env.API_PUBLIC_URL || '').trim().replace(/\/$/, '');
    const protocol = req.protocol || 'http';
    const host = req.get('host') || 'localhost:5000';
    const webhookUrl = `${publicBase || `${protocol}://${host}`}/api/webhooks/meta`;
    const adminView = isAdminLike(req.user);
    const verifyToken = adminView ? (process.env.META_VERIFY_TOKEN || '') : '';
    const hasVerifyToken = Boolean(process.env.META_VERIFY_TOKEN);
    const hasSecret = Boolean(process.env.META_APP_SECRET);
    const hasToken = Boolean(process.env.META_PAGE_ACCESS_TOKEN);
    const hasCompanyId = Boolean(process.env.META_COMPANY_ID);
    const allowUnsigned = process.env.META_ALLOW_UNSIGNED === 'true';
    const graphApiVersion = process.env.META_GRAPH_API_VERSION || 'v23.0';
    const pageId = process.env.META_PAGE_ID ? String(process.env.META_PAGE_ID).trim() : null;

    const missing = [];
    if (!hasVerifyToken) missing.push('META_VERIFY_TOKEN');
    if (!hasSecret && !allowUnsigned) missing.push('META_APP_SECRET');
    if (!hasToken) missing.push('META_PAGE_ACCESS_TOKEN');

    let companyCount = 0;
    let resolvedCompanyName = '';
    let recentLogs = [];
    if (adminView) {
      try {
        const [cnt, targetId, logs] = await Promise.all([
          Company.countDocuments(),
          resolveTenantCompanyId().catch(() => null),
          WebhookLog.find({ provider: 'meta-ads' }).sort({ createdAt: -1 }).limit(10).lean(),
        ]);
        companyCount = cnt;
        if (targetId) {
          const c = await Company.findById(targetId).select('name').lean();
          resolvedCompanyName = c?.name || '';
        }
        recentLogs = logs;
      } catch {
        // non-fatal diagnostics enrichment
      }
    }

    res.json({
      success: true,
      data: {
        webhookUrl,
        verifyToken,
        hasVerifyToken,
        hasSecret,
        hasToken,
        hasCompanyId,
        allowUnsigned,
        graphApiVersion,
        pageId,
        companyCount,
        resolvedCompanyName,
        recentLogs,
        missing,
        activeStatus: missing.length === 0 ? 'ready' : 'missing_env',
      },
    });
  } catch (error) {
    console.error('Error fetching Meta config:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// @desc    Run Live Meta Graph API & Webhook Diagnostics
// @route   GET /api/sales/meta-integration/diagnostics
// @access  Private (Admin / Sales Manager)
exports.getMetaDiagnostics = async (req, res) => {
  if (!isAdminLike(req.user)) {
    return res.status(403).json({ success: false, message: 'Only admins or sales managers can run Meta diagnostics.' });
  }
  const version = process.env.META_GRAPH_API_VERSION || 'v23.0';
  const pageId = process.env.META_PAGE_ID ? String(process.env.META_PAGE_ID).trim() : '';
  const token = process.env.META_PAGE_ACCESS_TOKEN ? String(process.env.META_PAGE_ACCESS_TOKEN).trim() : '';
  const hasSecret = Boolean(process.env.META_APP_SECRET);
  const allowUnsigned = process.env.META_ALLOW_UNSIGNED === 'true';
  const hasVerifyToken = Boolean(process.env.META_VERIFY_TOKEN);
  const issues = [];

  if (!hasVerifyToken) issues.push('META_VERIFY_TOKEN is missing on server.');
  if (!hasSecret && !allowUnsigned) issues.push('META_APP_SECRET is missing on server — every real Meta POST webhook is rejected with 401!');
  if (!token) issues.push('META_PAGE_ACCESS_TOKEN is missing on server — server cannot fetch lead details from Graph API.');
  if (!pageId) issues.push('META_PAGE_ID is not set — recommended so pull-sync and webhook matching target the right Facebook Page.');

  const result = {
    graphApiVersion: version,
    pageId: pageId || null,
    hasVerifyToken,
    hasSecret,
    hasToken: Boolean(token),
    allowUnsigned,
    tokenValid: false,
    tokenIdentity: null,
    subscribedToLeadgen: false,
    forms: [],
    issues,
    recentLogs: [],
  };

  try {
    result.recentLogs = await WebhookLog.find({ provider: 'meta-ads' }).sort({ createdAt: -1 }).limit(15).lean();
  } catch {
    // ignore offline log failure
  }

  if (token) {
    try {
      const meUrl = new URL(`https://graph.facebook.com/${version}/me`);
      meUrl.searchParams.set('fields', 'id,name');
      meUrl.searchParams.set('access_token', token);
      const me = await graphGetJson(meUrl);
      result.tokenValid = true;
      result.tokenIdentity = { id: me.id, name: me.name };
    } catch (err) {
      issues.push(`META_PAGE_ACCESS_TOKEN error: ${err.message}`);
    }

    if (pageId) {
      try {
        const subUrl = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/subscribed_apps`);
        subUrl.searchParams.set('access_token', token);
        const subData = await graphGetJson(subUrl);
        const apps = Array.isArray(subData.data) ? subData.data : [];
        result.subscribedApps = apps.map((a) => ({ id: a.id, name: a.name, fields: a.subscribed_fields || [] }));
        result.subscribedToLeadgen = apps.some((a) => (a.subscribed_fields || []).includes('leadgen'));
        if (!result.subscribedToLeadgen) {
          issues.push('Facebook Page is NOT subscribed to the "leadgen" webhook field for this App.');
        }
      } catch (err) {
        issues.push(`Page subscribed_apps check failed (ensure Page token has pages_manage_metadata): ${err.message}`);
      }

      try {
        const formsUrl = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/leadgen_forms`);
        formsUrl.searchParams.set('fields', 'id,name,status,leads_count');
        formsUrl.searchParams.set('limit', '25');
        formsUrl.searchParams.set('access_token', token);
        const formsData = await graphGetJson(formsUrl);
        result.forms = Array.isArray(formsData.data) ? formsData.data : [];
      } catch (err) {
        issues.push(`Could not read leadgen_forms (ensure token is a Page Access Token with leads_retrieval, NOT a WhatsApp token): ${err.message}`);
      }
    }
  }

  res.json({ success: true, data: result });
};

// @desc    Pull & Sync Recent Missed Leads from Meta Graph API
// @route   POST /api/sales/meta-integration/sync-now
// @access  Private (Admin / Sales Manager)
exports.syncMetaLeadsNow = async (req, res) => {
  if (!isAdminLike(req.user)) {
    return res.status(403).json({ success: false, message: 'Only admins or sales managers can trigger Meta lead sync.' });
  }
  const version = process.env.META_GRAPH_API_VERSION || 'v23.0';
  const pageId = process.env.META_PAGE_ID ? String(process.env.META_PAGE_ID).trim() : '';
  const token = process.env.META_PAGE_ACCESS_TOKEN ? String(process.env.META_PAGE_ACCESS_TOKEN).trim() : '';

  if (!token || !pageId) {
    return res.status(400).json({
      success: false,
      message: 'META_PAGE_ACCESS_TOKEN and META_PAGE_ID must both be configured on the server to pull missed leads.',
    });
  }

  try {
    const tenantCompany = (await getTenantCompanyId(req.user)) || (await resolveTenantCompanyId());
    const formsUrl = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(pageId)}/leadgen_forms`);
    formsUrl.searchParams.set('fields', 'id,name,status,leads_count');
    formsUrl.searchParams.set('limit', '25');
    formsUrl.searchParams.set('access_token', token);
    const formsRes = await graphGetJson(formsUrl);
    const forms = Array.isArray(formsRes.data) ? formsRes.data : [];

    let fetched = 0;
    let imported = 0;
    let enriched = 0;
    let duplicates = 0;
    const errors = [];
    const MAX_PAGES_PER_FORM = 10;

    for (const form of forms) {
      try {
        const firstUrl = new URL(`https://graph.facebook.com/${version}/${encodeURIComponent(form.id)}/leads`);
        firstUrl.searchParams.set('fields', 'id,created_time,field_data,form_id,campaign_id,campaign_name,ad_id,ad_name,adset_id,adset_name,platform');
        firstUrl.searchParams.set('limit', '100');
        firstUrl.searchParams.set('access_token', token);

        let nextUrl = firstUrl.toString();
        let pageCount = 0;

        while (nextUrl && pageCount < MAX_PAGES_PER_FORM) {
          if (!nextUrl.startsWith('https://graph.facebook.com/')) break;
          pageCount += 1;
          const leadsRes = await graphGetJson(nextUrl);
          const items = Array.isArray(leadsRes.data) ? leadsRes.data : [];
          fetched += items.length;

          for (const metaLead of items) {
            const outcome = await ingestMetaLeadObject({
              metaLead,
              event: { form_id: form.id, page_id: pageId },
              pageId,
              tenantCompany,
            });
            if (outcome.status === 'imported') imported += 1;
            else if (outcome.status === 'enriched') enriched += 1;
            else if (outcome.status === 'duplicate_meta_id' || outcome.status === 'duplicate_merged') duplicates += 1;
          }

          nextUrl = typeof leadsRes?.paging?.next === 'string' ? leadsRes.paging.next : '';
        }
      } catch (formErr) {
        errors.push(`Form "${form.name || form.id}": ${formErr.message}`);
      }
    }

    WebhookLog.create({
      company: tenantCompany || null,
      provider: 'meta-ads',
      direction: 'inbound',
      eventType: 'manual_sync',
      status: errors.length && imported === 0 && enriched === 0 ? 'failed' : 'success',
      statusCode: 200,
      payloadSummary: `Manual sync: forms=${forms.length}, fetched=${fetched}, imported=${imported}, enriched=${enriched}, duplicates=${duplicates}`,
      errorMessage: errors.slice(0, 2).join(' | ').slice(0, 300),
    }).catch(() => {});

    res.json({
      success: true,
      message: `Meta sync finished: ${imported} new lead(s) imported, ${enriched} existing lead(s) updated with form fields, ${duplicates} already up to date (checked ${forms.length} forms, ${fetched} scanned).`,
      data: { formsChecked: forms.length, fetched, imported, enriched, duplicates, errors },
    });
  } catch (error) {
    res.status(502).json({
      success: false,
      message: `Meta Graph API sync failed: ${error.message}`,
    });
  }
};

// @desc    Send Simulated Test Meta Lead
// @route   POST /api/sales/meta-integration/test-lead
// @access  Private
exports.createMetaTestLead = async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      company,
      industry,
      adName,
      campaignName,
      platform = 'fb',
      notes,
    } = req.body || {};

    const tenantCompany = (await getTenantCompanyId(req.user)) || null;
    const emp = req.user?._id
      ? await Employee.findOne({ user: req.user._id, deletedAt: null }).select('_id').lean()
      : null;

    const testId = 'meta_test_' + Date.now();

    const newLead = await Lead.create({
      name: name || 'Aarav Sharma (Test Lead)',
      email: email || `meta_test_${Date.now()}@example.com`,
      phone: phone || '+91 98765 43210',
      company: company || 'Meta Ads Prospect Corp',
      industry: industry || 'Technology',
      source: 'meta',
      tenantCompany,
      assignedTo: emp?._id || null,
      createdBy: req.user?._id || null,
      metaLeadId: testId,
      metaAttribution: {
        pageId: process.env.META_PAGE_ID || '104928392019482',
        formId: 'form_' + Math.floor(100000 + Math.random() * 900000),
        campaignId: 'camp_' + Math.floor(100000 + Math.random() * 900000),
        campaignName: campaignName || 'High Intent Home Buyers 2026',
        adId: 'ad_' + Math.floor(100000 + Math.random() * 900000),
        adName: adName || 'Luxury 3BHK Video Ad - Summer 2026',
        adsetName: campaignName || 'High Intent Home Buyers 25-45',
        platform: platform === 'ig' ? 'ig' : 'fb',
      },
      notes: [
        {
          content: notes || 'Simulated Meta Instant Form submission sent from CRM Meta Ads Sync Hub.',
          addedBy: req.user?._id,
          addedAt: new Date(),
        },
      ],
    });

    try {
      executeWorkflowEngine('lead_created', newLead).catch((err) => {
        console.warn('Workflow execution warning for test meta lead:', err.message);
      });
    } catch (wfErr) {
      console.warn('Workflow engine warning:', wfErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Test Meta Lead successfully ingested and routed to CRM!',
      data: newLead,
    });
  } catch (error) {
    console.error('Error creating test meta lead:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};
