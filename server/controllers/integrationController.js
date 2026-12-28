const crypto = require('crypto');
const mongoose = require('mongoose');
const nodemailer = require('nodemailer');
const Company = require('../models/Company');
const Employee = require('../models/Employee');
const Lead = require('../models/Lead');
const Contact = require('../models/Contact');
const Client = require('../models/Client');
const Deal = require('../models/Deal');
const FollowUp = require('../models/FollowUp');
const Invoice = require('../models/Invoice');
const Quotation = require('../models/Quotation');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const { getTenantCompanyId, getTenantUserAndEmployeeIds } = require('../utils/tenantHelper');
const { isSubscriptionCurrent } = require('../utils/subscriptionEntitlements');
const { encryptSecret, decryptSecret } = require('../utils/secretCipher');

const hashApiKey = (rawKey) => crypto.createHash('sha256').update(String(rawKey || '')).digest('hex');

const resolveAdminCompany = async (user, includeSecrets = false) => {
  const companyId = await getTenantCompanyId(user);
  if (companyId) {
    const query = Company.findById(companyId);
    if (includeSecrets) query.select('+smtpConfig.passEncrypted');
    const existing = await query;
    if (existing) return existing;
  }
  const roleSlug = typeof user?.role === 'object' ? user.role?.slug : user?.role;
  if (roleSlug === 'super_admin') {
    const query = Company.findOne().sort({ createdAt: 1 });
    if (includeSecrets) query.select('+smtpConfig.passEncrypted');
    return query;
  }
  return null;
};

exports.getIntegrationsSettings = async (req, res) => {
  try {
    const company = await resolveAdminCompany(req.user, true);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const smtp = company.smtpConfig || {};
    const keys = (company.apiKeys || [])
      .filter((k) => k.isActive !== false)
      .map((k) => ({
        _id: k._id,
        name: k.name,
        keyPrefix: k.keyPrefix,
        scopes: k.scopes,
        lastUsedAt: k.lastUsedAt,
        createdAt: k.createdAt,
      }));

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    res.json({
      success: true,
      data: {
        smtp: {
          enabled: Boolean(smtp.enabled),
          host: smtp.host || '',
          port: smtp.port || 587,
          secure: Boolean(smtp.secure),
          user: smtp.user || '',
          fromName: smtp.fromName || company.branding?.companyDisplayName || company.name || '',
          fromEmail: smtp.fromEmail || smtp.user || '',
          hasPassword: Boolean(smtp.passEncrypted),
        },
        apiKeys: keys,
        webhookEndpoint: `${baseUrl}/api/integrations/v1/leads`,
      },
    });
  } catch (error) {
    console.error('Error fetching integration settings:', error);
    res.status(500).json({ success: false, message: 'Failed to load integration settings' });
  }
};

exports.updateSmtpConfig = async (req, res) => {
  try {
    const company = await resolveAdminCompany(req.user, true);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const { enabled, host, port, secure, user, password, fromName, fromEmail } = req.body || {};
    const parsedPort = Number(port) || 587;

    if (enabled && (!String(host || '').trim() || !String(user || '').trim())) {
      return res.status(400).json({ success: false, message: 'SMTP host and username are required when enabled' });
    }

    const currentPassEncrypted = company.smtpConfig?.passEncrypted || '';
    const nextPassEncrypted = password && String(password).trim()
      ? encryptSecret(String(password).trim())
      : currentPassEncrypted;

    company.smtpConfig = {
      enabled: Boolean(enabled),
      host: String(host || '').trim(),
      port: parsedPort,
      secure: Boolean(secure !== undefined ? secure : parsedPort === 465),
      user: String(user || '').trim(),
      passEncrypted: nextPassEncrypted,
      fromName: String(fromName || '').trim(),
      fromEmail: String(fromEmail || '').trim(),
    };

    await company.save();

    res.json({
      success: true,
      message: 'Workspace SMTP configuration saved successfully',
      data: {
        enabled: company.smtpConfig.enabled,
        host: company.smtpConfig.host,
        port: company.smtpConfig.port,
        secure: company.smtpConfig.secure,
        user: company.smtpConfig.user,
        fromName: company.smtpConfig.fromName,
        fromEmail: company.smtpConfig.fromEmail,
        hasPassword: Boolean(company.smtpConfig.passEncrypted),
      },
    });
  } catch (error) {
    console.error('Error updating SMTP config:', error);
    res.status(500).json({ success: false, message: 'Failed to update SMTP settings' });
  }
};

exports.testSmtpConfig = async (req, res) => {
  try {
    const company = await resolveAdminCompany(req.user, true);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const body = req.body || {};
    const host = String(body.host || company.smtpConfig?.host || '').trim();
    const port = Number(body.port || company.smtpConfig?.port) || 587;
    const secure = typeof body.secure === 'boolean' ? body.secure : port === 465;
    const user = String(body.user || company.smtpConfig?.user || '').trim();
    const rawPass = body.password && String(body.password).trim()
      ? String(body.password).trim()
      : decryptSecret(company.smtpConfig?.passEncrypted);

    if (!host || !user || !rawPass) {
      return res.status(400).json({ success: false, message: 'SMTP host, username, and password are required to test' });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass: rawPass },
      tls: { rejectUnauthorized: false },
      connectionTimeout: 20000,
    });

    await transporter.verify();

    const targetEmail = String(body.testEmail || req.user.email || '').trim();
    if (targetEmail) {
      await transporter.sendMail({
        from: `"${body.fromName || company.smtpConfig?.fromName || company.name}" <${body.fromEmail || company.smtpConfig?.fromEmail || user}>`,
        to: targetEmail,
        subject: `SMTP Test Successful - ${company.name}`,
        text: `Your custom workspace SMTP server (${host}:${port}) is verified and sending emails from ${company.name}.`,
      });
    }

    res.json({
      success: true,
      message: targetEmail ? `SMTP verified & test email sent to ${targetEmail}!` : 'SMTP connection verified!',
    });
  } catch (error) {
    console.error('SMTP test error:', error.message);
    res.status(400).json({ success: false, message: `SMTP verification failed: ${error.message}` });
  }
};

exports.createApiKey = async (req, res) => {
  try {
    const company = await resolveAdminCompany(req.user);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const name = String(req.body?.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, message: 'API key name is required (e.g. Website Form Key)' });
    }

    const rawKey = `rk_live_${crypto.randomBytes(18).toString('hex')}`;
    const keyHash = hashApiKey(rawKey);
    const keyPrefix = rawKey.slice(0, 15);

    company.apiKeys.push({
      name,
      keyPrefix,
      keyHash,
      scopes: ['leads:write', 'leads:read'],
      isActive: true,
      createdBy: req.user._id,
    });
    await company.save();

    const created = company.apiKeys[company.apiKeys.length - 1];
    res.status(201).json({
      success: true,
      message: 'API key generated. Copy the secret key now — it will not be shown again.',
      data: {
        _id: created._id,
        name: created.name,
        keyPrefix: created.keyPrefix,
        scopes: created.scopes,
        createdAt: created.createdAt,
        plainTextKey: rawKey,
      },
    });
  } catch (error) {
    console.error('Error creating API key:', error);
    res.status(500).json({ success: false, message: 'Failed to create API key' });
  }
};

exports.revokeApiKey = async (req, res) => {
  try {
    const { keyId } = req.params;
    if (!mongoose.isValidObjectId(keyId)) {
      return res.status(400).json({ success: false, message: 'Invalid API key id' });
    }
    const company = await resolveAdminCompany(req.user);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const beforeLen = company.apiKeys.length;
    company.apiKeys = company.apiKeys.filter((k) => String(k._id) !== String(keyId));
    if (company.apiKeys.length === beforeLen) {
      return res.status(404).json({ success: false, message: 'API key not found' });
    }
    await company.save();

    res.json({ success: true, message: 'API key revoked permanently' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to revoke API key' });
  }
};

// GDPR / Portability: Full Tenant-Isolated Workspace JSON Backup
exports.exportWorkspaceData = async (req, res) => {
  try {
    const company = await resolveAdminCompany(req.user);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const { userIds, employeeIds } = await getTenantUserAndEmployeeIds(company._id);
    const tenantScope = [
      { tenantCompany: company._id },
      { createdBy: { $in: userIds } },
      ...(employeeIds.length || userIds.length ? [{ assignedTo: { $in: [...employeeIds, ...userIds] } }] : []),
    ];

    const [employees, leads, contacts, clients, deals, followUps, quotations, invoices] = await Promise.all([
      Employee.find({ $or: [{ company: company._id }, { user: { $in: userIds } }] })
        .populate('user', 'name email role department')
        .limit(5000)
        .lean(),
      Lead.find({ isDeleted: { $ne: true }, $or: tenantScope }).limit(5000).lean(),
      Contact.find({ $or: tenantScope }).limit(5000).lean(),
      Client.find({ $or: tenantScope }).limit(5000).lean(),
      Deal.find({ $or: tenantScope }).limit(5000).lean(),
      FollowUp.find({ $or: [{ company: company._id }, { createdBy: { $in: userIds } }] }).limit(5000).lean(),
      Quotation.find({ $or: tenantScope }).limit(5000).lean(),
      Invoice.find({ $or: [{ company: company._id }, { createdBy: { $in: userIds } }] }).limit(5000).lean(),
    ]);

    const exportBundle = {
      exportedAt: new Date().toISOString(),
      workspace: {
        id: company._id,
        name: company.name,
        slug: company.slug,
        email: company.email,
        phone: company.phone,
        industry: company.industry,
        gstin: company.gstin,
        subscriptionStatus: company.subscription?.status,
        planSlug: company.subscription?.planSlug,
      },
      counts: {
        employees: employees.length,
        leads: leads.length,
        contacts: contacts.length,
        clients: clients.length,
        deals: deals.length,
        followUps: followUps.length,
        quotations: quotations.length,
        invoices: invoices.length,
      },
      data: {
        employees,
        leads,
        contacts,
        clients,
        deals,
        followUps,
        quotations,
        invoices,
      },
    };

    const safeSlug = String(company.slug || company.name || 'workspace').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    const dateStamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}-backup-${dateStamp}.json"`);
    res.send(JSON.stringify(exportBundle, null, 2));
  } catch (error) {
    console.error('Error exporting workspace data:', error);
    res.status(500).json({ success: false, message: 'Failed to export workspace data' });
  }
};

// Public Developer API Endpoint: Create Lead using Tenant X-API-Key
exports.receivePublicApiLead = async (req, res) => {
  try {
    const headerAuth = req.get('authorization');
    const rawKey = req.get('x-api-key') || (headerAuth?.startsWith('Bearer rk_') ? headerAuth.slice(7).trim() : '');
    if (!rawKey) {
      return res.status(401).json({ success: false, message: 'Missing X-API-Key header' });
    }

    const keyHash = hashApiKey(rawKey);
    const company = await Company.findOne({
      'apiKeys': { $elemMatch: { keyHash, isActive: true } },
    }).populate('subscription.plan');

    if (!company) {
      return res.status(401).json({ success: false, message: 'Invalid or revoked API key' });
    }

    if (!isSubscriptionCurrent(company.subscription)) {
      return res.status(403).json({ success: false, message: 'Workspace subscription is inactive or expired' });
    }

    const plan = company.subscription?.plan || await SubscriptionPlan.findOne({ slug: company.subscription?.planSlug || 'starter' });
    const maxLeads = plan?.limits?.maxLeads ?? (company.subscription?.planSlug === 'starter' ? 1000 : 10000);
    const { userIds, employeeIds } = await getTenantUserAndEmployeeIds(company._id);
    const currentLeads = await Lead.countDocuments({
      isDeleted: { $ne: true },
      $or: [
        { tenantCompany: company._id },
        { createdBy: { $in: userIds } },
        ...(employeeIds.length || userIds.length ? [{ assignedTo: { $in: [...employeeIds, ...userIds] } }] : []),
      ],
    });
    if (currentLeads >= maxLeads) {
      return res.status(403).json({ success: false, message: `Lead limit reached (${maxLeads}). Upgrade subscription.` });
    }

    const { name, email, phone, company: leadCompany, source, notes, value } = req.body || {};
    if (!name && !phone && !email) {
      return res.status(400).json({ success: false, message: 'At least name, phone, or email is required' });
    }

    const lead = await Lead.create({
      name: String(name || leadCompany || phone || email || 'API Lead').trim(),
      email: email ? String(email).trim().toLowerCase() : '',
      phone: phone ? String(phone).trim() : '',
      company: leadCompany ? String(leadCompany).trim() : '',
      source: source ? String(source).trim() : 'api',
      notes: notes ? String(notes).trim() : '',
      value: Number(value) || 0,
      status: 'new',
      tenantCompany: company._id,
      createdBy: company.owner || userIds[0],
    });

    await Company.updateOne(
      { _id: company._id, 'apiKeys.keyHash': keyHash },
      { $set: { 'apiKeys.$.lastUsedAt': new Date() } }
    );

    res.status(201).json({
      success: true,
      message: 'Lead created via API',
      data: {
        _id: lead._id,
        name: lead.name,
        email: lead.email,
        phone: lead.phone,
        status: lead.status,
      },
    });
  } catch (error) {
    console.error('Error receiving API lead:', error);
    res.status(500).json({ success: false, message: 'Failed to ingest API lead' });
  }
};
