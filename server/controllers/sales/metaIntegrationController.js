const Lead = require('../../models/Lead');
const Employee = require('../../models/Employee');
const { executeWorkflowEngine } = require('../workflowController');
const { getTenantCompanyId } = require('../../utils/tenantHelper');

const isAdminLike = (user) => {
  const role = typeof user?.role === 'object' ? user.role?.slug : user?.role;
  return ['super_admin', 'admin', 'sales_manager'].includes(String(role || '').toLowerCase());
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
    const verifyToken = isAdminLike(req.user) ? (process.env.META_VERIFY_TOKEN || '') : '';
    const hasVerifyToken = Boolean(process.env.META_VERIFY_TOKEN);
    const hasSecret = Boolean(process.env.META_APP_SECRET);
    const hasToken = Boolean(process.env.META_PAGE_ACCESS_TOKEN);
    const hasCompanyId = Boolean(process.env.META_COMPANY_ID);
    const pageId = process.env.META_PAGE_ID || null;

    const missing = [];
    if (!hasVerifyToken) missing.push('META_VERIFY_TOKEN');
    if (!hasSecret) missing.push('META_APP_SECRET');
    if (!hasToken) missing.push('META_PAGE_ACCESS_TOKEN');

    res.json({
      success: true,
      data: {
        webhookUrl,
        verifyToken,
        hasVerifyToken,
        hasSecret,
        hasToken,
        hasCompanyId,
        pageId,
        missing,
        activeStatus: missing.length === 0 ? 'ready' : 'missing_env',
      },
    });
  } catch (error) {
    console.error('Error fetching Meta config:', error);
    res.status(500).json({ success: false, message: error.message });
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
