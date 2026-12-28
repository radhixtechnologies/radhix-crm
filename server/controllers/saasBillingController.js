const crypto = require('crypto');
const Company = require('../models/Company');
const User = require('../models/User');
const Lead = require('../models/Lead');
const Invoice = require('../models/Invoice');
const Campaign = require('../models/Campaign');
const WorkflowRule = require('../models/WorkflowRule');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { getRoleSlug } = require('../middlewares/auth');
const logActivity = require('../utils/activityLogger');

const ADDON_CATALOG = [
  { id: 'users_5', label: '+5 Team Users', category: 'seats', amount: 499, unit: 'month', description: 'Add 5 extra staff logins immediately.' },
  { id: 'leads_5k', label: '+5,000 Leads Capacity', category: 'crm', amount: 399, unit: 'month', description: 'Expand monthly lead storage & routing.' },
  { id: 'whatsapp_10k', label: '+10,000 WhatsApp Messages', category: 'messaging', amount: 999, unit: 'pack', description: 'Prepaid Cloud API broadcast & follow-up credits.' },
  { id: 'ai_calls_500', label: '+500 AI Voice Calls', category: 'ai', amount: 1499, unit: 'pack', description: 'Automated AI calling minutes pack.' },
  { id: 'storage_10gb', label: '+10 GB Secure Storage', category: 'storage', amount: 299, unit: 'month', description: 'Extra space for invoices, KYC & docs.' },
];

const isAdminOrSuper = (user) => ['super_admin', 'admin'].includes(getRoleSlug(user));

exports.getQuotaOverview = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId
      ? await Company.findById(companyId).populate('subscription.plan').lean()
      : null;
    const plan = company?.subscription?.plan || {};

    const [users, leads, invoices, campaigns, automations] = await Promise.all([
      User.countDocuments({ isActive: true, ...(companyId ? { company: companyId } : {}) }),
      Lead.countDocuments({ isDeleted: { $ne: true }, ...(companyId ? { tenantCompany: companyId } : {}) }),
      Invoice.countDocuments(companyId ? { company: companyId } : {}),
      Campaign.countDocuments(companyId ? { company: companyId } : {}).catch(() => 0),
      WorkflowRule.countDocuments({ isActive: true, ...(companyId ? { company: companyId } : {}) }).catch(() => 0),
    ]);

    const planLimits = plan.limits || {};
    const limits = {
      users: Number(planLimits.maxEmployees ?? plan.maxUsers) || 25,
      leads: Number(planLimits.maxLeads ?? plan.maxLeads) || 10000,
      invoices: Number(plan.maxInvoices) || 5000,
      campaigns: Number(plan.maxCampaigns) || 50,
      automations: Number(plan.maxAutomations) || 25,
    };

    const pct = (u, l) => (l > 0 ? Math.min(100, Math.round((u / l) * 100)) : 0);

    res.json({
      success: true,
      data: {
        companyName: company?.name || 'Platform Global',
        planName: plan.name || company?.subscription?.planSlug || 'Enterprise',
        status: company?.subscription?.status || 'active',
        expiryDate: company?.subscription?.currentPeriodEnd || null,
        quotas: [
          { key: 'users', label: 'Active Users', used: users, limit: limits.users, percent: pct(users, limits.users) },
          { key: 'leads', label: 'Leads Stored', used: leads, limit: limits.leads, percent: pct(leads, limits.leads) },
          { key: 'invoices', label: 'GST Invoices', used: invoices, limit: limits.invoices, percent: pct(invoices, limits.invoices) },
          { key: 'campaigns', label: 'Marketing Campaigns', used: campaigns, limit: limits.campaigns, percent: pct(campaigns, limits.campaigns) },
          { key: 'automations', label: 'Active Automations', used: automations, limit: limits.automations, percent: pct(automations, limits.automations) },
        ],
        addonOrders: company?.addonOrders || [],
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getAddonCatalog = (req, res) => {
  res.json({ success: true, data: ADDON_CATALOG });
};

exports.requestAddonPack = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admins can request add-on packs.' });
    }
    const { packId, quantity = 1 } = req.body || {};
    const pack = ADDON_CATALOG.find((p) => p.id === packId);
    if (!pack) return res.status(400).json({ success: false, message: 'Invalid add-on pack.' });
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) return res.status(400).json({ success: false, message: 'Attach a workspace company first.' });

    const qty = Math.max(1, Math.min(20, Number(quantity) || 1));
    const order = {
      packId: pack.id,
      label: pack.label,
      quantity: qty,
      amount: pack.amount * qty,
      status: 'requested',
      requestedBy: req.user._id,
      requestedAt: new Date(),
    };
    const company = await Company.findByIdAndUpdate(companyId, { $push: { addonOrders: order } }, { new: true });
    await logActivity(req.user._id, 'request_addon_pack', 'subscription', 'Company', companyId, order, req.ip).catch(() => {});

    res.status(201).json({
      success: true,
      message: `Add-on request placed: ${qty}× ${pack.label} (₹${order.amount.toLocaleString('en-IN')}).`,
      data: company?.addonOrders || [],
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getBillingInvoices = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId
      ? await Company.findById(companyId).populate('subscription.plan').lean()
      : null;

    const invoices = [];
    if (company?.subscription) {
      const planPrice = Number(
        company.subscription.billingCycle === 'yearly'
          ? company.subscription.plan?.priceYearly ?? company.subscription.plan?.priceMonthly ?? 0
          : company.subscription.plan?.priceMonthly ?? company.subscription.plan?.price?.monthly ?? 0
      );
      const gst = Math.round(planPrice * 0.18 * 100) / 100;
      invoices.push({
        invoiceNumber: `RDX-SAAS-${new Date(company.subscription.currentPeriodStart || Date.now()).getFullYear()}-${String(company._id).slice(-5).toUpperCase()}`,
        issueDate: company.subscription.currentPeriodStart || company.createdAt || new Date(),
        planName: company.subscription.plan?.name || company.subscription.planSlug || 'Starter',
        sacCode: '998314',
        taxableAmount: planPrice,
        gstAmount: gst,
        cgst: Math.round((gst / 2) * 100) / 100,
        sgst: Math.round((gst / 2) * 100) / 100,
        total: Math.round((planPrice + gst) * 100) / 100,
        status: company.subscription.status === 'active' ? 'paid' : company.subscription.status,
        buyerName: company.name,
        buyerGstin: company.gstin || '',
      });
    }
    for (const ao of company?.addonOrders || []) {
      const gst = Math.round(Number(ao.amount || 0) * 0.18 * 100) / 100;
      invoices.push({
        invoiceNumber: `RDX-ADD-${String(ao._id || crypto.randomBytes(2).toString('hex')).slice(-5).toUpperCase()}`,
        issueDate: ao.requestedAt || new Date(),
        planName: `Add-On: ${ao.quantity}× ${ao.label}`,
        sacCode: '998314',
        taxableAmount: Number(ao.amount || 0),
        gstAmount: gst,
        cgst: Math.round((gst / 2) * 100) / 100,
        sgst: Math.round((gst / 2) * 100) / 100,
        total: Math.round((Number(ao.amount || 0) + gst) * 100) / 100,
        status: ao.status === 'active' ? 'paid' : 'pending',
        buyerName: company.name,
        buyerGstin: company.gstin || '',
      });
    }
    res.json({
      success: true,
      data: invoices,
      supplier: {
        name: process.env.PLATFORM_COMPANY_NAME || 'Radhix Technologies',
        gstin: process.env.PLATFORM_GSTIN || '',
        address: process.env.COMPANY_ADDRESS || 'India',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getCustomDomain = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId ? await Company.findById(companyId).select('customDomain name').lean() : null;
    res.json({
      success: true,
      data: company?.customDomain || { domain: '', status: 'unconfigured', verificationToken: '' },
      cnameTarget: 'crm.radhix.com',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateCustomDomain = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admins can configure custom domains.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) return res.status(400).json({ success: false, message: 'Attach a workspace company first.' });

    const domain = String(req.body?.domain || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) {
      return res.status(400).json({ success: false, message: 'Enter a valid domain like crm.yourcompany.com' });
    }
    const token = `radhix-verify-${crypto.randomBytes(8).toString('hex')}`;
    const updated = await Company.findByIdAndUpdate(
      companyId,
      { $set: { customDomain: { domain, verificationToken: token, status: 'pending_dns', updatedAt: new Date() } } },
      { new: true }
    ).select('customDomain');

    res.json({
      success: true,
      message: `Custom domain "${domain}" saved! Add the CNAME + TXT DNS records below to activate SSL.`,
      data: updated?.customDomain,
      cnameTarget: 'crm.radhix.com',
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getSsoConfig = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId ? await Company.findById(companyId).select('ssoConfig').lean() : null;
    res.json({
      success: true,
      data: company?.ssoConfig || { enabled: false, provider: 'google', allowedDomain: '', clientId: '', enforceSso: false },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateSsoConfig = async (req, res) => {
  try {
    if (!isAdminOrSuper(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace admins can configure SSO.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) return res.status(400).json({ success: false, message: 'Attach a workspace company first.' });

    const { enabled, provider, allowedDomain, clientId, enforceSso } = req.body || {};
    const clean = {
      enabled: Boolean(enabled),
      provider: ['google', 'microsoft', 'saml'].includes(provider) ? provider : 'google',
      allowedDomain: String(allowedDomain || '').trim().toLowerCase(),
      clientId: String(clientId || '').trim(),
      enforceSso: Boolean(enforceSso),
      updatedAt: new Date(),
    };
    const updated = await Company.findByIdAndUpdate(companyId, { $set: { ssoConfig: clean } }, { new: true }).select('ssoConfig');
    await logActivity(req.user._id, 'update_sso_config', 'settings', 'Company', companyId, { provider: clean.provider, enabled: clean.enabled }, req.ip).catch(() => {});

    res.json({ success: true, message: 'SSO settings saved securely.', data: updated?.ssoConfig });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
