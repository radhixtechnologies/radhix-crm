const mongoose = require('mongoose');
const crypto = require('crypto');
const Company = require('../models/Company');
const User = require('../models/User');
const Lead = require('../models/Lead');
const Client = require('../models/Client');
const Deal = require('../models/Deal');
const FollowUp = require('../models/FollowUp');
const Invoice = require('../models/Invoice');
const FieldVisit = require('../models/FieldVisit');
const Contact = require('../models/Contact');
const Ticket = require('../models/Ticket');
const WebhookLog = require('../models/WebhookLog');
const ActivityLog = require('../models/ActivityLog');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { getRoleSlug } = require('../middlewares/auth');
const { intakeLeadWithRouting } = require('../utils/leadIntake');
const { getActiveStreamCount, emitTenantEvent } = require('../utils/realtimeHub');
const { getCronSnapshot } = require('../utils/cronRegistry');
const { getStorageConfigSummary } = require('../utils/storageProvider');
const { sendEmail } = require('../utils/emailService');

const isAdminOrSuper = (user) => {
  const role = getRoleSlug(user);
  return role === 'super_admin' || role === 'admin';
};

// Public safe platform metadata (used on Legal, Pricing & Landing pages)
exports.getPlatformPublicInfo = async (req, res) => {
  res.json({
    success: true,
    data: {
      appName: process.env.APP_NAME || 'Radhix CRM',
      companyName: process.env.PLATFORM_COMPANY_NAME || process.env.COMPANY_NAME || 'Radhix Technologies',
      supportEmail: process.env.PLATFORM_SUPPORT_EMAIL || 'support@radhix.com',
      gstin: process.env.PLATFORM_GSTIN || '',
      address: process.env.COMPANY_ADDRESS || 'India',
      website: process.env.FRONTEND_URL || 'https://crm.radhix.com',
    },
  });
};

// Public Demo / Contact form -> creates Lead inside platform owner workspace
exports.submitPublicDemoLead = async (req, res) => {
  try {
    const {
      name,
      email = '',
      phone = '',
      company = '',
      industry = 'general',
      teamSize = '',
      message = '',
      requestType = 'demo',
    } = req.body || {};

    if (!name || !String(name).trim() || (!String(phone).trim() && !String(email).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Name and either Phone or Email are required.',
      });
    }

    const platformCompany =
      (process.env.META_COMPANY_ID && mongoose.isValidObjectId(process.env.META_COMPANY_ID)
        ? await Company.findById(process.env.META_COMPANY_ID).select('_id').lean()
        : null) || (await Company.findOne().sort({ createdAt: 1 }).select('_id').lean());

    const summary = [
      `Type: ${requestType}`,
      teamSize ? `Team Size: ${teamSize}` : '',
      industry ? `Industry: ${industry}` : '',
      message ? `Message: ${String(message).trim().slice(0, 600)}` : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const result = await intakeLeadWithRouting({
      companyId: platformCompany?._id || null,
      sourceLabel: requestType === 'contact' ? 'Website Contact' : 'Book Demo',
      summaryNote: summary,
      leadFields: {
        name: String(name).trim().slice(0, 120),
        email: String(email || '').trim().toLowerCase().slice(0, 160),
        phone: String(phone || '').trim().slice(0, 40),
        company: String(company || '').trim().slice(0, 140),
        industry: String(industry || 'general').trim().slice(0, 80),
        source: 'website',
        status: 'new',
        notes: [{ content: `Public ${requestType} inquiry:\n${summary}`, addedBy: null }],
      },
    });

    WebhookLog.create({
      company: platformCompany?._id || null,
      provider: 'website-demo',
      direction: 'inbound',
      eventType: requestType,
      status: 'success',
      statusCode: 201,
      payloadSummary: `${name} (${phone || email})`.slice(0, 200),
    }).catch(() => {});

    emitTenantEvent(platformCompany?._id || null, 'lead.created', {
      title: `New ${requestType === 'contact' ? 'Contact' : 'Demo'} Lead: ${String(name).trim()}`,
      subtitle: `${company || industry} · ${phone || email}`,
      actionUrl: result?.lead?._id ? `/sales/leads/${result.lead._id}` : '/sales/leads',
    });

    res.status(201).json({
      success: true,
      message: 'Thank you! Our team will reach out shortly.',
      isDuplicate: Boolean(result?.isDuplicate),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to submit request right now. Please try again.' });
  }
};

// Sanitized frontend crash/error reporter
exports.reportClientError = async (req, res) => {
  try {
    const refId = `ERR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const route = String(req.body?.route || '').slice(0, 200);
    const message = String(req.body?.message || 'Client error').slice(0, 300);
    const kind = String(req.body?.kind || 'react_boundary').slice(0, 60);
    console.warn(`[ClientError ${refId}] kind=${kind} route=${route} msg=${message}`);
    res.json({ success: true, refId });
  } catch {
    res.json({ success: true, refId: 'ERR-LOG' });
  }
};

// Trial Onboarding: Seed realistic sample records tagged isDemoData: true
exports.seedDemoData = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admins can load sample data.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'A company workspace is required.' });
    }

    const existingDemo = await Lead.countDocuments({ tenantCompany: companyId, isDemoData: true });
    if (existingDemo > 0) {
      return res.status(400).json({
        success: false,
        message: 'Sample demo data is already loaded. Clear it first before seeding again.',
      });
    }

    const suffix = Date.now().toString().slice(-4);
    const demoLeads = await Lead.insertMany([
      {
        name: 'Aarav Mehta (Demo)',
        email: `aarav.demo${suffix}@example.com`,
        phone: '+91 98200 11001',
        company: 'Skyline Buildtech',
        source: 'website',
        status: 'qualified',
        estimatedValue: 185000,
        tenantCompany: companyId,
        createdBy: req.user._id,
        isDemoData: true,
        notes: [{ content: 'Interested in annual multi-branch SaaS package.', addedBy: req.user._id }],
      },
      {
        name: 'Neha Verma (Demo)',
        email: `neha.demo${suffix}@example.com`,
        phone: '+91 98200 11002',
        company: 'Verma Diagnostics',
        source: 'referral',
        status: 'contacted',
        estimatedValue: 75000,
        tenantCompany: companyId,
        createdBy: req.user._id,
        isDemoData: true,
        notes: [{ content: 'Asked for clinic OPD queue & Rx demo.', addedBy: req.user._id }],
      },
      {
        name: 'Rohan Kapoor (Demo)',
        email: `rohan.demo${suffix}@example.com`,
        phone: '+91 98200 11003',
        company: 'UrbanStyle Retail',
        source: 'indiamart',
        status: 'new',
        estimatedValue: 48000,
        tenantCompany: companyId,
        createdBy: req.user._id,
        isDemoData: true,
      },
    ]);

    const demoClient = await Client.create({
      name: 'Apex Enterprises (Demo)',
      email: `billing.demo${suffix}@example.com`,
      phone: '+91 98200 22001',
      company: 'Apex Enterprises Pvt Ltd',
      tenantCompany: companyId,
      createdBy: req.user._id,
      status: 'active',
      isDemoData: true,
    });

    const demoDeal = await Deal.create({
      title: 'Apex Annual CRM Rollout (Demo)',
      tenantCompany: companyId,
      createdBy: req.user._id,
      client: demoClient._id,
      leadId: demoLeads[0]._id,
      contactName: demoClient.name,
      email: demoClient.email,
      phone: demoClient.phone,
      company: demoClient.company,
      value: 145000,
      stage: 'proposal',
      probability: 65,
      isDemoData: true,
    });

    const tomorrow = new Date(Date.now() + 86400000);
    await FollowUp.insertMany([
      {
        type: 'lead',
        relatedId: demoLeads[0]._id,
        title: 'Demo call with Aarav Mehta',
        description: 'Walk through pricing & GST billing module.',
        scheduledDate: tomorrow,
        scheduledTime: '11:00',
        typeOfFollowUp: 'call',
        status: 'pending',
        createdBy: req.user._id,
        company: companyId,
        isDemoData: true,
      },
      {
        type: 'deal',
        relatedId: demoDeal._id,
        title: 'Close proposal with Apex Enterprises',
        description: 'Confirm onboarding date & annual invoice.',
        scheduledDate: new Date(Date.now() + 2 * 86400000),
        scheduledTime: '15:30',
        typeOfFollowUp: 'meeting',
        status: 'pending',
        createdBy: req.user._id,
        company: companyId,
        isDemoData: true,
      },
    ]);

    const due = new Date(Date.now() + 5 * 86400000);
    await Invoice.create({
      company: companyId,
      invoiceNumber: `DEMO-INV-${suffix}`,
      client: demoClient._id,
      relatedDeal: demoDeal._id,
      issueDate: new Date(),
      dueDate: due,
      items: [{ name: 'Radhix CRM Enterprise License (Demo)', quantity: 1, rate: 25000, taxRate: 18, amount: 25000 }],
      subtotal: 25000,
      tax: 4500,
      total: 29500,
      balanceDue: 29500,
      status: 'pending',
      createdBy: req.user._id,
      isDemoData: true,
    });

    await FieldVisit.create({
      company: companyId,
      user: req.user._id,
      lead: demoLeads[0]._id,
      prospectName: 'Skyline Buildtech Office (Demo)',
      prospectPhone: '+91 98200 11001',
      purpose: 'demo',
      status: 'completed',
      checkInAt: new Date(Date.now() - 3600000),
      checkOutAt: new Date(Date.now() - 1800000),
      durationMinutes: 30,
      checkInLocation: { address: 'Demo Business Park, MG Road' },
      outcome: 'interested',
      notes: 'Team loved the live pipeline & WhatsApp automation.',
      isDemoData: true,
    });

    res.status(201).json({
      success: true,
      message: 'Sample demo data loaded successfully! Explore Leads, Deals, Follow-ups, Invoices & Field Visits.',
      counts: { leads: 3, clients: 1, deals: 1, followUps: 2, invoices: 1, fieldVisits: 1 },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.clearDemoData = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admins can clear sample data.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'A company workspace is required.' });
    }

    const [leads, clients, deals, followUps, invoices, visits] = await Promise.all([
      Lead.deleteMany({ tenantCompany: companyId, isDemoData: true }),
      Client.deleteMany({ tenantCompany: companyId, isDemoData: true }),
      Deal.deleteMany({ tenantCompany: companyId, isDemoData: true }),
      FollowUp.deleteMany({ company: companyId, isDemoData: true }),
      Invoice.deleteMany({ company: companyId, isDemoData: true }),
      FieldVisit.deleteMany({ company: companyId, isDemoData: true }),
    ]);

    res.json({
      success: true,
      message: 'All sample demo records removed cleanly.',
      deleted: {
        leads: leads.deletedCount || 0,
        clients: clients.deletedCount || 0,
        deals: deals.deletedCount || 0,
        followUps: followUps.deletedCount || 0,
        invoices: invoices.deletedCount || 0,
        fieldVisits: visits.deletedCount || 0,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getDemoDataStatus = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) return res.json({ success: true, hasDemoData: false, count: 0 });
    const count = await Lead.countDocuments({ tenantCompany: companyId, isDemoData: true });
    res.json({ success: true, hasDemoData: count > 0, count });
  } catch {
    res.json({ success: true, hasDemoData: false, count: 0 });
  }
};

// Super Admin Ops Health Console
exports.getOpsHealth = async (req, res) => {
  try {
    let dbState = 'disconnected';
    let dbPingMs = null;
    if (mongoose.connection.readyState === 1 && mongoose.connection.db) {
      dbState = 'connected';
      const t0 = Date.now();
      await mongoose.connection.db.admin().ping().catch(() => null);
      dbPingMs = Date.now() - t0;
    }

    const mem = process.memoryUsage();
    const webhookFilter = {};
    if (req.query.provider) webhookFilter.provider = String(req.query.provider).toLowerCase();
    if (req.query.status) webhookFilter.status = String(req.query.status).toLowerCase();

    const [webhooks, webhookStats, deletionRequests] = await Promise.all([
      WebhookLog.find(webhookFilter).sort({ createdAt: -1 }).limit(60).lean(),
      WebhookLog.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]).catch(() => []),
      Company.find({ 'deletionRequest.status': 'pending' })
        .select('name email deletionRequest')
        .sort({ 'deletionRequest.requestedAt': -1 })
        .lean(),
    ]);

    res.json({
      success: true,
      data: {
        system: {
          nodeVersion: process.version,
          uptimeSeconds: Math.floor(process.uptime()),
          rssMb: Math.round(mem.rss / 1048576),
          heapUsedMb: Math.round(mem.heapUsed / 1048576),
          env: process.env.NODE_ENV || 'development',
        },
        database: { state: dbState, pingMs: dbPingMs },
        realtime: { activeSseConnections: getActiveStreamCount() },
        storage: getStorageConfigSummary(),
        backup: {
          enabled: process.env.CRM_BACKUP_ENABLED === 'true',
          schedule: '0 2 * * * UTC (AES-256-GCM encrypted)',
          dirConfigured: Boolean(process.env.CRM_BACKUP_DIR),
          keyConfigured: /^[a-f0-9]{64}$/i.test(process.env.CRM_BACKUP_KEY || ''),
        },
        crons: getCronSnapshot(),
        webhookStats: webhookStats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
        webhooks,
        deletionRequests,
        integrationsConfigured: {
          smtp: Boolean(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS),
          razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
          metaAds: Boolean(process.env.META_PAGE_ACCESS_TOKEN && process.env.META_VERIFY_TOKEN),
          whatsapp: Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID),
          aiCalling: Boolean(process.env.BOLNA_API_KEY || process.env.RETELL_API_KEY || process.env.VAPI_API_KEY),
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.replayWebhookLog = async (req, res) => {
  try {
    const log = await WebhookLog.findById(req.params.id);
    if (!log) return res.status(404).json({ success: false, message: 'Webhook log not found' });
    if (!log.replayPayload || typeof log.replayPayload !== 'object') {
      return res.status(400).json({ success: false, message: 'No replayable lead payload stored for this event.' });
    }

    if (log.provider === 'meta-ads' && log.replayPayload.leadgen_id) {
      const { saveMetaLead } = require('./metaLeadWebhookController');
      await saveMetaLead(log.replayPayload, log.replayPayload.page_id || '');
    } else {
      await intakeLeadWithRouting({
        companyId: log.company || null,
        sourceLabel: `Replay:${log.provider}`,
        leadFields: {
          name: String(log.replayPayload.name || 'Recovered Lead'),
          email: String(log.replayPayload.email || ''),
          phone: String(log.replayPayload.phone || ''),
          company: String(log.replayPayload.company || ''),
          source: 'webhook',
          status: 'new',
        },
      });
    }

    log.status = 'success';
    log.replayedAt = new Date();
    log.errorMessage = '';
    await log.save();

    res.json({ success: true, message: 'Webhook replayed successfully!' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.exportPlatformSummary = async (req, res) => {
  try {
    const SubscriptionPlan = require('../models/SubscriptionPlan');
    const [companiesCount, usersCount, leadsCount, plansCount, webhookStats, pendingDeletions] = await Promise.all([
      Company.countDocuments(),
      User.countDocuments({ isActive: true }),
      Lead.countDocuments({ isDeleted: { $ne: true } }),
      SubscriptionPlan.countDocuments().catch(() => 0),
      WebhookLog.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]).catch(() => []),
      Company.countDocuments({ 'deletionRequest.status': 'pending' }),
    ]);

    const snapshot = {
      exportedAt: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      totals: {
        workspaces: companiesCount,
        activeUsers: usersCount,
        leads: leadsCount,
        plans: plansCount,
        pendingDeletionRequests: pendingDeletions,
      },
      webhookStats: webhookStats.reduce((acc, s) => ({ ...acc, [s._id]: s.count }), {}),
      storage: getStorageConfigSummary(),
      crons: getCronSnapshot(),
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="radhix-platform-summary.json"');
    res.send(JSON.stringify(snapshot, null, 2));
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.sendTestSmtp = async (req, res) => {
  try {
    const to = String(req.body?.email || req.user?.email || '').trim();
    if (!to || !to.includes('@')) {
      return res.status(400).json({ success: false, message: 'Valid email required' });
    }
    await sendEmail({
      to,
      subject: 'Radhix CRM — SMTP Diagnostic Test',
      html: `<p>Your production SMTP configuration is working properly! Sent at ${new Date().toISOString()}.</p>`,
    });
    res.json({ success: true, message: `Diagnostic email sent to ${to}` });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message || 'SMTP test failed' });
  }
};

// DPDP / GDPR Account Deletion Request
exports.requestWorkspaceDeletion = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admin can request account deletion.' });
    }
    const { password, reason = '' } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Confirm your password to submit deletion request.' });
    }

    const fullUser = await User.findById(req.user._id).select('+password');
    if (!fullUser || !(await fullUser.matchPassword(password))) {
      return res.status(401).json({ success: false, message: 'Invalid password confirmation.' });
    }

    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'No workspace attached to this account.' });
    }

    const company = await Company.findByIdAndUpdate(
      companyId,
      {
        $set: {
          'deletionRequest.status': 'pending',
          'deletionRequest.reason': String(reason || '').trim().slice(0, 500),
          'deletionRequest.requestedBy': req.user._id,
          'deletionRequest.requestedAt': new Date(),
        },
      },
      { new: true }
    ).select('name email deletionRequest');

    ActivityLog.create({
      user: req.user._id,
      action: 'workspace_deletion_requested',
      entity: 'Company',
      entityId: companyId,
      description: `Workspace deletion requested for ${company?.name || companyId}`,
    }).catch(() => {});

    const notifyTo = process.env.PLATFORM_SUPPORT_EMAIL || req.user.email;
    sendEmail({
      to: notifyTo,
      subject: `Workspace Deletion Request — ${company?.name || companyId}`,
      html: `<p>Admin <strong>${req.user.email}</strong> requested DPDP account deletion for <strong>${company?.name}</strong>.</p><p>Reason: ${String(reason || 'Not specified')}</p>`,
    }).catch(() => {});

    res.json({
      success: true,
      message: 'Deletion request submitted for compliance review. Our team will verify and confirm before removing data.',
      deletionRequest: company?.deletionRequest,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// In-App Help Widget -> creates Ticket inside CRM support queue
exports.submitInAppSupportTicket = async (req, res) => {
  try {
    const {
      subject,
      description,
      category = 'bug',
      priority = 'medium',
      routeUrl = '',
      userAgent = '',
    } = req.body || {};

    if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
      return res.status(400).json({ success: false, message: 'Subject and description are required.' });
    }

    const email = req.user.email || 'user@radhix.com';
    const nameParts = String(req.user.name || 'CRM User').trim().split(/\s+/);
    let contact = await Contact.findOne({ email });
    if (!contact) {
      contact = await Contact.create({
        firstName: nameParts[0] || 'CRM',
        lastName: nameParts.slice(1).join(' ') || 'User',
        email,
        company: req.user?.company?.name || 'Radhix Tenant',
      });
    }

    const fullDesc = `${String(description).trim()}\n\n---\nRoute: ${String(routeUrl).slice(0, 200)}\nBrowser: ${String(userAgent).slice(0, 200)}\nUser: ${email}`;
    const ticket = await Ticket.create({
      contact: contact._id,
      subject: `[${String(category).toUpperCase()}] ${String(subject).trim().slice(0, 140)}`,
      description: fullDesc,
      priority: ['low', 'medium', 'high', 'urgent'].includes(priority) ? priority : 'medium',
      category,
      type: category === 'feature' ? 'feature' : category === 'bug' ? 'problem' : 'question',
      status: 'new',
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      ticketNumber: ticket.ticketNumber,
      message: `Ticket ${ticket.ticketNumber} created! Our support team has received it.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
