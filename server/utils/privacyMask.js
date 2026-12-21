const Company = require('../models/Company');

const roleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role) || '';

const isAdminOrManager = (user) => {
  const role = roleSlug(user);
  return role === 'super_admin' || role === 'admin' || role.endsWith('_admin') || role.endsWith('_manager');
};

const maskPhone = (phone) => {
  const raw = String(phone || '').trim();
  if (!raw) return raw;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `${raw.startsWith('+') ? '+' : ''}${'•'.repeat(Math.max(4, digits.length - 4))}${digits.slice(-4)}`;
};

const maskEmail = (email) => {
  const raw = String(email || '').trim();
  if (!raw || !raw.includes('@')) return raw;
  const [local, domain] = raw.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local[0]}${'*'.repeat(Math.min(5, local.length - 1))}@${domain}`;
};

const securitySettingsCache = new Map();
const CACHE_TTL_MS = 30 * 1000;

const invalidateSecuritySettingsCache = (companyId) => {
  if (companyId) securitySettingsCache.delete(String(companyId));
  else securitySettingsCache.clear();
};

const normalizeSecuritySettings = (raw) => ({
  maskLeadContactForReps: Boolean(raw?.maskLeadContactForReps),
  disableCsvExportForReps: Boolean(raw?.disableCsvExportForReps),
  enforce2FAForAdmins: Boolean(raw?.enforce2FAForAdmins),
  sessionTimeoutMinutes: Number(raw?.sessionTimeoutMinutes) || 10080,
});

const getCompanySecuritySettings = async (user) => {
  if (user?.company && typeof user.company === 'object' && user.company.securitySettings) {
    return normalizeSecuritySettings(user.company.securitySettings);
  }
  const companyId = user?.company?._id || user?.company || null;
  if (!companyId) return normalizeSecuritySettings({});

  const key = String(companyId);
  const cached = securitySettingsCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.settings;
  }

  const company = await Company.findById(companyId).select('securitySettings').lean();
  const settings = normalizeSecuritySettings(company?.securitySettings);
  securitySettingsCache.set(key, { settings, ts: Date.now() });
  return settings;
};

const maskLeadRecord = (lead) => {
  if (!lead) return lead;
  const obj = typeof lead.toObject === 'function' ? lead.toObject() : { ...lead };
  if (obj.phone) obj.phone = maskPhone(obj.phone);
  if (obj.email) obj.email = maskEmail(obj.email);
  obj.contactMasked = true;
  return obj;
};

const applyLeadMaskingIfNeeded = async (leads, user) => {
  if (isAdminOrManager(user)) return leads;
  const settings = await getCompanySecuritySettings(user);
  if (!settings.maskLeadContactForReps) return leads;
  if (Array.isArray(leads)) return leads.map(maskLeadRecord);
  return maskLeadRecord(leads);
};

const assertCsvExportAllowed = async (user) => {
  if (isAdminOrManager(user)) return true;
  const settings = await getCompanySecuritySettings(user);
  if (settings.disableCsvExportForReps) {
    const err = new Error('CSV export is disabled for sales reps by your workspace administrator.');
    err.statusCode = 403;
    throw err;
  }
  return true;
};

module.exports = {
  isAdminOrManager,
  maskPhone,
  maskEmail,
  getCompanySecuritySettings,
  invalidateSecuritySettingsCache,
  maskLeadRecord,
  applyLeadMaskingIfNeeded,
  assertCsvExportAllowed,
};
