export const CRM_APP_URL = (import.meta.env.VITE_CRM_APP_URL || 'https://crm.radhix.com').replace(/\/$/, '');
export const CRM_API_URL = (import.meta.env.VITE_CRM_API_URL || `${CRM_APP_URL}/api`).replace(/\/$/, '');

export const getSignupUrl = (planSlug = 'pro', billingCycle = 'monthly') =>
  `${CRM_APP_URL}/signup?plan=${encodeURIComponent(planSlug)}&cycle=${encodeURIComponent(billingCycle)}`;

export const getLoginUrl = () => `${CRM_APP_URL}/login`;
