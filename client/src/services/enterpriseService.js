import api from './api';

export const enterpriseService = {
  // Client Self-Service Portal
  generateClientPortalLink: (clientId, data = {}) => api.post(`/sales/clients/${clientId}/portal-link`, data),
  revokeClientPortalLink: (clientId) => api.delete(`/sales/clients/${clientId}/portal-link`),
  getPublicClientPortal: (token) => api.get(`/public/client-portal/${token}`),
  createPortalTicket: (token, data) => api.post(`/public/client-portal/${token}/tickets`, data),
  submitPortalCsat: (token, data) => api.post(`/public/client-portal/${token}/csat`, data),

  // AMC, Domain & Hosting Renewals
  getRenewals: (params) => api.get('/sales/renewals', { params }),
  createRenewalInvoice: (clientId, assetId, data = {}) =>
    api.post(`/sales/renewals/${clientId}/${assetId}/create-invoice`, data),
  sendRenewalReminder: (clientId, assetId) =>
    api.post(`/sales/renewals/${clientId}/${assetId}/send-reminder`),
  markAssetRenewed: (clientId, assetId, data = {}) =>
    api.post(`/sales/renewals/${clientId}/${assetId}/mark-renewed`, data),

  // Contracts & Digital e-Sign
  getContractTemplates: () => api.get('/sales/contracts/templates'),
  getContracts: (params) => api.get('/sales/contracts', { params }),
  createContract: (data) => api.post('/sales/contracts', data),
  updateContract: (id, data) => api.put(`/sales/contracts/${id}`, data),
  deleteContract: (id) => api.delete(`/sales/contracts/${id}`),
  shareContract: (id, data = {}) => api.post(`/sales/contracts/${id}/share`, data),
  getPublicContract: (token) => api.get(`/public/contracts/${token}`),
  signPublicContract: (token, data) => api.post(`/public/contracts/${token}/sign`, data),

  // Partner / Reseller Tracker
  getPartners: (params) => api.get('/sales/partners', { params }),
  createPartner: (data) => api.post('/sales/partners', data),
  updatePartner: (id, data) => api.put(`/sales/partners/${id}`, data),
  recordPartnerPayout: (id, data) => api.post(`/sales/partners/${id}/payouts`, data),
  deletePartner: (id) => api.delete(`/sales/partners/${id}`),

  // GST Compliance & Tally XML Exports
  getGstSummary: (params) => api.get('/finance/gst/summary', { params }),
  downloadGstr1Json: (params) => api.get('/finance/gst/gstr1/json', { params, responseType: 'blob' }),
  downloadGstr1Csv: (params) => api.get('/finance/gst/gstr1/csv', { params, responseType: 'blob' }),
  downloadTallyXml: (params) => api.get('/finance/gst/tally-xml', { params, responseType: 'blob' }),

  // Security Center & Setup Wizard
  getWorkspaceSecurity: () => api.get('/auth/workspace-security'),
  updateWorkspaceSecurity: (data) => api.put('/auth/workspace-security', data),
  getSetupStatus: () => api.get('/auth/setup-status'),
  getTwoFactorStatus: () => api.get('/auth/factor'),
  startTwoFactorSetup: (password) => api.post('/auth/factor/setup', { password }),
  confirmTwoFactorSetup: (password, code) => api.post('/auth/factor/confirm', { password, code }),
  disableTwoFactor: (password, code) => api.post('/auth/factor/disable', { password, code }),
};
