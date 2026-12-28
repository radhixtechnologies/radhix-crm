const INDUSTRY_SUITE_IDS = [
  'automotive',
  'construction',
  'gym',
  'healthcare',
  'institute',
  'manufacturing',
  'real-estate',
  'restaurant',
  'retail',
  'salon',
  'travel',
];

const isSubscriptionCurrent = (subscription, now = new Date()) => {
  if (!subscription) return false;

  const expiry = subscription.status === 'trial'
    ? subscription.trialEndsAt
    : subscription.status === 'active'
      ? subscription.currentPeriodEnd
      : null;

  const expiryDate = expiry ? new Date(expiry) : null;
  return Boolean(expiryDate && !Number.isNaN(expiryDate.getTime()) && expiryDate > now);
};

const isPlanModuleAllowed = (plan, moduleName) => {
  const modules = Array.isArray(plan?.allowedModules) ? plan.allowedModules : [];
  return modules.includes('all') || modules.includes(moduleName);
};

const isPlanSuiteAllowed = (company, suiteId) => {
  const subscription = company?.subscription;
  const plan = subscription?.plan;
  const target = String(suiteId || '').toLowerCase().trim();
  if (!INDUSTRY_SUITE_IDS.includes(target)) return false;
  const planSuites = Array.isArray(plan?.allowedSuites)
    ? plan.allowedSuites.map((suite) => String(suite || '').toLowerCase().trim())
    : [];
  if (!target || (!planSuites.includes('all') && !planSuites.includes(target))) return false;

  const maxSuites = Number(plan?.maxSuites);
  const suiteLimit = Number.isFinite(maxSuites) && maxSuites > 0 ? maxSuites : 1;
  const hasExplicitList = Array.isArray(subscription?.allowedSuites);
  const selectedSuites = hasExplicitList
    ? [...new Set(subscription.allowedSuites.map((suite) => String(suite || '').toLowerCase().trim()).filter((s) => s && s !== 'general'))]
    : [];

  if (selectedSuites.includes('all')) {
    return suiteLimit >= 11 || String(company?.industry || '').toLowerCase().trim() === target;
  }
  if (hasExplicitList) {
    if (selectedSuites.length === 0 || selectedSuites.length > suiteLimit) return false;
    return selectedSuites.includes(target);
  }

  return String(company?.industry || '').toLowerCase().trim() === target;
};

const DEFAULT_GRACE_DAYS = 3;

const getDunningState = (subscription, now = new Date()) => {
  if (!subscription) return { state: 'expired', daysPastDue: 0, graceDaysLeft: 0 };
  const status = String(subscription.status || 'trial').toLowerCase();
  const expiry = status === 'trial' ? subscription.trialEndsAt : subscription.currentPeriodEnd;
  const expiryDate = expiry ? new Date(expiry) : null;
  if (!expiryDate || Number.isNaN(expiryDate.getTime())) {
    return { state: 'expired', daysPastDue: 0, graceDaysLeft: 0 };
  }
  if (['canceled', 'cancelled'].includes(status)) {
    return { state: 'suspended', daysPastDue: 0, graceDaysLeft: 0 };
  }
  const diffMs = expiryDate.getTime() - now.getTime();
  if (diffMs > 0) {
    return { state: 'active', daysPastDue: 0, graceDaysLeft: 0, daysRemaining: Math.ceil(diffMs / 86400000) };
  }
  const graceDays = Number(subscription.graceDays ?? DEFAULT_GRACE_DAYS);
  const daysPastDue = Math.floor(Math.abs(diffMs) / 86400000);
  if (daysPastDue < graceDays) {
    return { state: 'grace', daysPastDue, graceDaysLeft: graceDays - daysPastDue };
  }
  return { state: 'expired', daysPastDue, graceDaysLeft: 0 };
};

module.exports = {
  INDUSTRY_SUITE_IDS,
  DEFAULT_GRACE_DAYS,
  isSubscriptionCurrent,
  getDunningState,
  isPlanModuleAllowed,
  isPlanSuiteAllowed,
};

