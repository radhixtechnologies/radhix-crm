const crypto = require('crypto');
const mongoose = require('mongoose');
const Company = require('../../models/Company');
const WebhookLog = require('../../models/WebhookLog');
const Employee = require('../../models/Employee');
const Lead = require('../../models/Lead');
const { resolveCompanyRecord, maskApiKey, isMaskedValue, getEffectiveAiConfig, initiateAiCallForLead } = require('../../services/aiCallingService');
const { parseExternalLeadPayload, intakeLeadWithRouting } = require('../../utils/leadIntake');
const logActivity = require('../../utils/activityLogger');

const sendError = (res, error) => res.status(error.statusCode || 500).json({ success: false, message: error.message });
const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const canManageSalesTeam = (user) => {
  const role = getRoleSlug(user) || '';
  return role === 'super_admin' || role === 'admin' || role.endsWith('_admin') || role.endsWith('_manager');
};

const buildExternalWebhookUrls = (req, secret = '', companyId = '') => {
  const base = (process.env.API_PUBLIC_URL || (req ? `${req.protocol}://${req.get('host')}` : 'http://localhost:5000')).replace(/\/$/, '');
  const queryParams = new URLSearchParams();
  if (companyId) queryParams.set('companyId', String(companyId));
  if (secret) queryParams.set('secret', String(secret));
  const qs = queryParams.toString();
  const suffix = qs ? `?${qs}` : '';
  return {
    indiamart: `${base}/api/webhooks/leads/indiamart${suffix}`,
    justdial: `${base}/api/webhooks/leads/justdial${suffix}`,
    tradeindia: `${base}/api/webhooks/leads/tradeindia${suffix}`,
    wordpress: `${base}/api/webhooks/leads/wordpress${suffix}`,
    custom: `${base}/api/webhooks/leads/custom${suffix}`,
  };
};

exports.getLeadRoutingConfig = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Admins or Sales Managers can view Lead Routing settings' });
  }
  try {
    const company = await resolveCompanyRecord(req.user);
    const routing = company?.leadRouting || {};
    const companyFilter = company?._id ? { company: company._id } : { _id: null };

    const salesReps = await Employee.find({
      status: 'active',
      deletedAt: null,
      department: { $regex: /sales/i },
      ...companyFilter,
    })
      .sort({ employeeId: 1, createdAt: 1 })
      .select('employeeId department designation user')
      .populate('user', 'name email')
      .lean();

    const repIds = salesReps.map((r) => r._id);
    const openCounts = repIds.length
      ? await Lead.aggregate([
          { $match: { assignedTo: { $in: repIds }, isDeleted: { $ne: true }, status: { $nin: ['converted', 'lost'] } } },
          { $group: { _id: '$assignedTo', openLeads: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(openCounts.map((c) => [String(c._id), c.openLeads]));

    res.json({
      success: true,
      data: {
        roundRobinEnabled: Boolean(routing.roundRobinEnabled),
        duplicateGuardEnabled: routing.duplicateGuardEnabled !== false,
        autoCallExternalLeads: Boolean(routing.autoCallExternalLeads),
        slaAutoReassignEnabled: Boolean(routing.slaAutoReassignEnabled),
        slaHours: Number(routing.slaHours) || 4,
        hasWebhookSecret: Boolean(routing.externalWebhookSecret),
        webhookSecretMasked: routing.externalWebhookSecret ? maskApiKey(routing.externalWebhookSecret) : '',
        webhookUrls: buildExternalWebhookUrls(req, routing.externalWebhookSecret, company?._id),
        salesPool: salesReps.map((rep) => ({
          _id: rep._id,
          employeeId: rep.employeeId,
          name: rep.user?.name || rep.employeeId || 'Sales Rep',
          email: rep.user?.email || '',
          designation: rep.designation || 'Sales',
          openLeads: countMap.get(String(rep._id)) || 0,
        })),
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.updateLeadRoutingConfig = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Admins or Sales Managers can update Lead Routing settings' });
  }
  try {
    const company = await resolveCompanyRecord(req.user);
    if (!company) return res.status(404).json({ success: false, message: 'Company record not found' });

    const existing = company.leadRouting || {};
    const {
      roundRobinEnabled,
      duplicateGuardEnabled,
      autoCallExternalLeads,
      externalWebhookSecret,
      slaAutoReassignEnabled,
      slaHours,
    } = req.body;

    company.leadRouting = {
      roundRobinEnabled: roundRobinEnabled !== undefined ? Boolean(roundRobinEnabled) : existing.roundRobinEnabled,
      lastAssignedIndex: existing.lastAssignedIndex ?? -1,
      duplicateGuardEnabled:
        duplicateGuardEnabled !== undefined ? Boolean(duplicateGuardEnabled) : existing.duplicateGuardEnabled !== false,
      autoCallExternalLeads:
        autoCallExternalLeads !== undefined ? Boolean(autoCallExternalLeads) : existing.autoCallExternalLeads,
      externalWebhookSecret:
        externalWebhookSecret !== undefined && !isMaskedValue(externalWebhookSecret)
          ? String(externalWebhookSecret).trim()
          : existing.externalWebhookSecret,
      slaAutoReassignEnabled:
        slaAutoReassignEnabled !== undefined ? Boolean(slaAutoReassignEnabled) : existing.slaAutoReassignEnabled,
      slaHours:
        slaHours !== undefined ? Math.min(72, Math.max(1, Number(slaHours) || 4)) : existing.slaHours || 4,
    };

    await company.save();

    await logActivity(
      req.user._id,
      'config_change',
      'settings',
      'LeadRouting',
      company._id,
      {
        roundRobinEnabled: company.leadRouting.roundRobinEnabled,
        duplicateGuardEnabled: company.leadRouting.duplicateGuardEnabled,
        slaAutoReassignEnabled: company.leadRouting.slaAutoReassignEnabled,
        slaHours: company.leadRouting.slaHours,
      },
      req.ip
    );

    res.json({
      success: true,
      message: 'Lead Routing, SLA & Protection settings saved!',
      data: {
        roundRobinEnabled: company.leadRouting.roundRobinEnabled,
        duplicateGuardEnabled: company.leadRouting.duplicateGuardEnabled,
        autoCallExternalLeads: company.leadRouting.autoCallExternalLeads,
        slaAutoReassignEnabled: company.leadRouting.slaAutoReassignEnabled,
        slaHours: company.leadRouting.slaHours,
        hasWebhookSecret: Boolean(company.leadRouting.externalWebhookSecret),
        webhookSecretMasked: company.leadRouting.externalWebhookSecret ? maskApiKey(company.leadRouting.externalWebhookSecret) : '',
        webhookUrls: buildExternalWebhookUrls(req, company.leadRouting.externalWebhookSecret, company?._id),
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.simulateExternalLeadWebhook = async (req, res) => {
  if (!canManageSalesTeam(req.user)) {
    return res.status(403).json({ success: false, message: 'Only Admins or Sales Managers can simulate portal webhooks' });
  }
  try {
    const company = await resolveCompanyRecord(req.user);
    const provider = String(req.body.provider || 'indiamart').toLowerCase();
    const parsed = parseExternalLeadPayload(provider, req.body);

    const { isDuplicate, lead, roundRobinAssigned } = await intakeLeadWithRouting({
      leadFields: {
        name: parsed.name,
        phone: parsed.phone,
        email: parsed.email,
        company: parsed.company,
        industry: parsed.industry,
        source: parsed.source,
        createdBy: req.user._id,
        notes: parsed.notesText ? [{ content: `[${provider.toUpperCase()} Test Lead] ${parsed.notesText}`, addedBy: req.user._id }] : [],
      },
      companyId: company?._id || null,
      sourceLabel: `${provider.toUpperCase()} Portal`,
      actorUser: req.user,
      summaryNote: parsed.notesText || 'Simulated portal inquiry',
    });

    res.status(isDuplicate ? 200 : 201).json({
      success: true,
      isDuplicate,
      roundRobinAssigned,
      leadId: lead._id,
      leadName: lead.name,
      message: isDuplicate
        ? `Duplicate Guard triggered! Matched existing lead "${lead.name}" and logged Re-inquiry remark.`
        : `New ${provider.toUpperCase()} lead "${lead.name}" created${roundRobinAssigned ? ' & auto-assigned via Round-Robin' : ''}!`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

exports.receiveExternalLeadWebhook = async (req, res) => {
  try {
    const provider = String(req.params.provider || 'custom').toLowerCase();
    const providedSecret = String(req.query.secret || req.get('x-webhook-secret') || '').trim();
    const rawCompanyId = req.query.companyId ? String(req.query.companyId).trim() : '';

    if (rawCompanyId && !mongoose.isValidObjectId(rawCompanyId)) {
      return res.status(400).json({ success: false, message: 'Invalid companyId parameter' });
    }

    let company = null;
    if (rawCompanyId) {
      company = await Company.findById(rawCompanyId);
      if (!company) {
        return res.status(404).json({ success: false, message: 'Company not found for external lead webhook' });
      }
    } else if (providedSecret) {
      company = await Company.findOne({ 'leadRouting.externalWebhookSecret': providedSecret });
      if (!company) {
        return res.status(401).json({ success: false, message: 'Invalid external lead webhook secret' });
      }
    } else {
      return res.status(401).json({ success: false, message: 'Webhook companyId or secret is required' });
    }

    const expectedSecret = String(company?.leadRouting?.externalWebhookSecret || '').trim();
    if (!expectedSecret) {
      return res.status(401).json({ success: false, message: 'External lead webhook secret is not configured for this company' });
    }
    const a = Buffer.from(providedSecret, 'utf8');
    const b = Buffer.from(expectedSecret, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ success: false, message: 'Invalid external lead webhook secret' });
    }

    // Justdial URL verification ping support
    if (provider === 'justdial' && (req.query.ping === 'true' || req.query.verify === 'true')) {
      return res.status(200).send('RECEIVED');
    }

    // Merge query parameters (Justdial HTTP GET Push) + JSON/form body (POST webhooks)
    const rawPayload = {
      ...(req.query || {}),
      ...(req.body && typeof req.body === 'object' ? req.body : {}),
    };
    delete rawPayload.secret;
    delete rawPayload.companyId;
    delete rawPayload.format;

    const parsed = parseExternalLeadPayload(provider, rawPayload);
    if (!parsed.phone && !parsed.email && !parsed.name) {
      return res.status(400).json({ success: false, message: 'Missing lead name/phone/email in webhook payload' });
    }

    const { isDuplicate, lead, roundRobinAssigned } = await intakeLeadWithRouting({
      leadFields: {
        name: parsed.name,
        phone: parsed.phone,
        email: parsed.email,
        company: parsed.company,
        industry: parsed.industry,
        source: parsed.source,
        notes: parsed.notesText ? [{ content: `[${provider.toUpperCase()} Webhook] ${parsed.notesText}`, addedBy: null }] : [],
      },
      companyId: company?._id || null,
      sourceLabel: provider.toUpperCase(),
      summaryNote: parsed.notesText,
    });

    if (!isDuplicate && lead.phone && (company?.leadRouting?.autoCallExternalLeads || company?.aiCalling?.autoCallNewLeads)) {
      getEffectiveAiConfig({ companyId: company?._id })
        .then((aiCfg) => {
          if (aiCfg?.enabled) {
            return initiateAiCallForLead({ lead, companyId: company._id });
          }
          return null;
        })
        .catch((err) => console.warn('External lead Auto AI Call skipped:', err.message));
    }

    if (provider === 'justdial' && (req.query.format === 'text' || req.get('accept') === 'text/plain')) {
      return res.status(200).send('RECEIVED');
    }

    WebhookLog.create({
      company: company?._id || null,
      provider: provider || 'external',
      direction: 'inbound',
      eventType: isDuplicate ? 'lead_duplicate' : 'lead_created',
      status: 'success',
      statusCode: req.method === 'GET' || isDuplicate ? 200 : 201,
      payloadSummary: `${parsed.name || ''} (${parsed.phone || parsed.email || ''})`.slice(0, 200),
      replayPayload: { name: parsed.name, phone: parsed.phone, email: parsed.email, company: parsed.company },
    }).catch(() => {});

    const statusCode = req.method === 'GET' || isDuplicate ? 200 : 201;
    res.status(statusCode).json({
      success: true,
      status: 'RECEIVED',
      message: 'RECEIVED',
      isDuplicate,
      roundRobinAssigned,
      leadId: lead._id,
    });
  } catch (error) {
    WebhookLog.create({
      provider: String(req.params.provider || 'external').toLowerCase(),
      direction: 'inbound',
      eventType: 'lead_error',
      status: 'failed',
      statusCode: 500,
      errorMessage: String(error?.message || 'Webhook error').slice(0, 300),
      payloadSummary: 'External lead webhook failed',
    }).catch(() => {});
    sendError(res, error);
  }
};
