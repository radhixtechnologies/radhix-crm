const Company = require('../models/Company');
const Employee = require('../models/Employee');
const Lead = require('../models/Lead');
const Client = require('../models/Client');
const Quotation = require('../models/Quotation');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { getCompanySecuritySettings, isAdminOrManager, invalidateSecuritySettingsCache } = require('../utils/privacyMask');

exports.getWorkspaceSecurity = async (req, res) => {
  try {
    const settings = await getCompanySecuritySettings(req.user);
    res.json({ success: true, data: settings, canManage: isAdminOrManager(req.user) });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.updateWorkspaceSecurity = async (req, res) => {
  try {
    if (!isAdminOrManager(req.user)) {
      return res.status(403).json({ success: false, message: 'Only workspace administrators can update security policies.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'No workspace company linked to this account.' });
    }

    const update = {};
    if (req.body.maskLeadContactForReps !== undefined) {
      update['securitySettings.maskLeadContactForReps'] = Boolean(req.body.maskLeadContactForReps);
    }
    if (req.body.disableCsvExportForReps !== undefined) {
      update['securitySettings.disableCsvExportForReps'] = Boolean(req.body.disableCsvExportForReps);
    }
    if (req.body.enforce2FAForAdmins !== undefined) {
      update['securitySettings.enforce2FAForAdmins'] = Boolean(req.body.enforce2FAForAdmins);
    }
    if (req.body.sessionTimeoutMinutes !== undefined) {
      update['securitySettings.sessionTimeoutMinutes'] = Math.min(43200, Math.max(15, Number(req.body.sessionTimeoutMinutes) || 10080));
    }

    const company = await Company.findByIdAndUpdate(companyId, { $set: update }, { new: true })
      .select('securitySettings')
      .lean();
    invalidateSecuritySettingsCache(companyId);
    res.json({
      success: true,
      data: company?.securitySettings || {},
      message: 'Workspace security policies updated!',
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.getSetupWizardStatus = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const [company, employeeCount, leadCount, clientCount, quoteCount] = await Promise.all([
      companyId ? Company.findById(companyId).select('name gstin logo branding upiId bankDetails securitySettings').lean() : null,
      Employee.countDocuments(companyId ? { company: companyId, deletedAt: null } : { deletedAt: null }),
      Lead.countDocuments(companyId ? { tenantCompany: companyId, isDeleted: { $ne: true } } : { isDeleted: { $ne: true } }),
      Client.countDocuments(companyId ? { tenantCompany: companyId } : {}),
      Quotation.countDocuments(companyId ? { tenantCompany: companyId, isDeleted: { $ne: true } } : { isDeleted: { $ne: true } }),
    ]);

    const metaReady = Boolean(
      process.env.META_VERIFY_TOKEN &&
      process.env.META_APP_SECRET &&
      process.env.META_PAGE_ACCESS_TOKEN &&
      process.env.META_COMPANY_ID
    );
    const brandDone = Boolean(company?.name && (company?.gstin || company?.branding?.logo || company?.upiId));
    const securityDone = Boolean(
      company?.securitySettings?.maskLeadContactForReps ||
      company?.securitySettings?.disableCsvExportForReps ||
      company?.securitySettings?.enforce2FAForAdmins
    );

    const steps = [
      {
        id: 'branding',
        title: 'Company Branding, GST & UPI Details',
        description: 'Add your company logo, GSTIN, bank account and UPI ID for branded invoices & quotations.',
        done: brandDone,
        path: '/settings/branding',
        cta: 'Configure Branding',
      },
      {
        id: 'team',
        title: 'Add Sales Team / Employees',
        description: `Currently ${employeeCount} team member(s) added in your workspace.`,
        done: employeeCount > 1,
        path: '/employees',
        cta: 'Manage Team',
      },
      {
        id: 'integrations',
        title: 'Connect Meta Ads / WhatsApp Leads',
        description: metaReady ? 'Meta Ads webhook environment is configured and ready.' : 'Set Meta Ads env vars on backend API to auto-import FB/IG form leads.',
        done: metaReady,
        path: '/sales/leads',
        cta: 'Open Meta Sync',
      },
      {
        id: 'pipeline',
        title: 'Create First Lead, Client & Quotation',
        description: `Leads: ${leadCount} • Clients: ${clientCount} • Quotations: ${quoteCount}`,
        done: leadCount > 0 && clientCount > 0,
        path: '/sales/leads',
        cta: 'Open Leads',
      },
      {
        id: 'security',
        title: 'Enable Anti-Data-Theft & 2FA Controls',
        description: 'Protect customer phone numbers, lock CSV exports for reps, and enable Authenticator 2FA.',
        done: securityDone,
        path: '/settings/security',
        cta: 'Open Security Center',
      },
    ];

    const completed = steps.filter((s) => s.done).length;
    res.json({
      success: true,
      data: {
        steps,
        completed,
        total: steps.length,
        percent: Math.round((completed / steps.length) * 100),
      },
    });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};
