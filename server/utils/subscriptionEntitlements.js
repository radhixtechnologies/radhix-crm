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
  const selectedSuites = Array.isArray(subscription?.allowedSuites)
    ? [...new Set(subscription.allowedSuites.map((suite) => String(suite || '').toLowerCase().trim()).filter(Boolean))]
    : [];

  if (selectedSuites.includes('all')) {
    return suiteLimit >= 11 || String(company?.industry || '').toLowerCase().trim() === target;
  }
  if (selectedSuites.length > suiteLimit) return false;

  return selectedSuites.includes(target) ||
    (selectedSuites.length === 0 && String(company?.industry || '').toLowerCase().trim() === target);
};

module.exports = {
  INDUSTRY_SUITE_IDS,
  isSubscriptionCurrent,
  isPlanModuleAllowed,
  isPlanSuiteAllowed,
};

