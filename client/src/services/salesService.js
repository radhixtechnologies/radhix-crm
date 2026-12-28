import api from './api';

export const normalizeSalesListResponse = (response) => {
  const payload = response?.data ?? {};
  const data = Array.isArray(payload.data)
    ? payload.data
    : Array.isArray(payload.items)
      ? payload.items
      : [];

  const meta = payload.meta ?? {};
  const total = Number(payload.total ?? meta.total ?? data.length ?? 0) || 0;
  const page = Number(payload.page ?? meta.page ?? 1) || 1;
  const limit = Number(payload.limit ?? meta.limit ?? 10) || 10;
  const pages = Number(payload.pages ?? meta.pages ?? (total > 0 ? Math.ceil(total / limit) : 0)) || 0;

  return {
    success: !!payload.success,
    data,
    total,
    page,
    limit,
    pages,
    meta,
    summary: payload.summary ?? null,
  };
};

export const salesService = {
  // Lead services
  draftMessage: options => api.post('/sales/assistant/draft', options),
  getLeads: (params) => api.get('/sales/leads', { params }),
  getLead: (id) => api.get(`/sales/leads/${id}`),
  getLeadOwners: () => api.get('/sales/lead-owners'),
  createLead: (data) => api.post('/sales/leads', data),
  updateLead: (id, data) => api.put(`/sales/leads/${id}`, data),
  deleteLead: (id) => api.delete(`/sales/leads/${id}`),
  assignLead: (id, employeeId) => api.put(`/sales/leads/${id}/assign`, { employeeId }),
  addLeadNote: (id, data) => api.post(`/sales/leads/${id}/notes`, typeof data === 'string' ? { content: data } : data),
  changeLeadStatus: (id, status, previousStatus) => api.put(`/sales/leads/${id}/status`, { status, previousStatus }),
  addCommunication: (id, data) => api.post(`/sales/leads/${id}/communication`, data),
  convertLead: (id, data) => api.post(`/sales/leads/${id}/convert`, data),
  enrollLeadStudent: (id, data) => api.post(`/sales/leads/${id}/enroll`, data),
  bulkAssignLeads: (leadIds, employeeId) => api.put('/sales/leads/bulk/assign', { leadIds, employeeId }),
  bulkUpdateStatus: (leadIds, status) => api.put('/sales/leads/bulk/status', { leadIds, status }),
  bulkDeleteLeads: (leadIds) => api.post('/sales/leads/bulk/delete', { leadIds }),

  // Lead Import services
  downloadLeadTemplate: () => api.get('/sales/leads/import/template', { responseType: 'blob' }),
  exportLeadsCsv: (params) => api.get('/sales/leads/export/csv', { params, responseType: 'blob' }),
  previewLeadImport: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/sales/leads/import/preview', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },
  previewLeadTextImport: (payload) => api.post('/sales/leads/import/text/preview', payload),
  importLeadsFromText: (payload) => api.post('/sales/leads/import/text', payload),
  importLeads: (file) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/sales/leads/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
  },

  // Meta Ads Integration services
  getMetaConfig: () => api.get('/sales/meta-integration/config'),
  getMetaDiagnostics: () => api.get('/sales/meta-integration/diagnostics'),
  syncMetaLeadsNow: () => api.post('/sales/meta-integration/sync-now'),
  sendMetaTestLead: (data) => api.post('/sales/meta-integration/test-lead', data),


  // Client services
  getClients: (params) => api.get('/sales/clients', { params }),
  getClient: (id) => api.get(`/sales/clients/${id}`),
  createClient: (data) => api.post('/sales/clients', data),
  updateClient: (id, data) => api.put(`/sales/clients/${id}`, data),
  deleteClient: (id, force = false) => api.delete(`/sales/clients/${id}${force ? '?force=true' : ''}`),
  bulkDeleteClients: (clientIds, force = false) => api.post('/sales/clients/bulk/delete', { clientIds, force }),
  addContact: (id, data) => api.post(`/sales/clients/${id}/contacts`, data),
  addClientNote: (id, content) => api.post(`/sales/clients/${id}/notes`, { content }),
  uploadClientDocument: (id, formData) =>
    api.post(`/sales/clients/${id}/documents`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  deleteClientDocument: (id, docId) => api.delete(`/sales/clients/${id}/documents/${docId}`),
  addClientAsset: (id, data) => api.post(`/sales/clients/${id}/assets`, data),
  updateClientAsset: (id, assetId, data) => api.put(`/sales/clients/${id}/assets/${assetId}`, data),
  deleteClientAsset: (id, assetId) => api.delete(`/sales/clients/${id}/assets/${assetId}`),
  recordClientPayment: (id, data) => api.post(`/sales/clients/${id}/payments`, data),
  getContacts: (params) => api.get('/contacts', { params }),

  // Deal services
  getDeals: (params) => api.get('/sales/deals', { params }),
  getDeal: (id) => api.get(`/sales/deals/${id}`),
  createDeal: (data) => api.post('/sales/deals', data),
  updateDeal: (id, data) => api.put(`/sales/deals/${id}`, data),
  deleteDeal: (id) => api.delete(`/sales/deals/${id}`),
  changeDealStage: (id, stage, additionalData = {}) => api.patch(`/sales/deals/${id}/stage`, { stage, ...additionalData }),
  convertDealToClient: (id) => api.post(`/sales/deals/${id}/convert-to-client`),
  addDealNote: (id, content) => api.post(`/sales/deals/${id}/notes`, { content }),

  // Proposal services
  getProposals: (params) => api.get('/sales/proposals', { params }),
  getProposal: (id) => api.get(`/sales/proposals/${id}`),
  createProposal: (data) => api.post('/sales/proposals', data),
  updateProposal: (id, data) => api.put(`/sales/proposals/${id}`, data),
  deleteProposal: (id) => api.delete(`/sales/proposals/${id}`),
  generateProposalPDF: (id) => api.post(`/sales/proposals/${id}/generate-pdf`),
  emailProposal: (id) => api.post(`/sales/proposals/${id}/email`),
  convertToInvoice: (id) => api.post(`/sales/proposals/${id}/convert-to-invoice`),

  // Quotation services
  getQuotations: (params) => api.get('/sales/quotations', { params }),
  getQuotation: (id) => api.get(`/sales/quotations/${id}`),
  createQuotation: (data) => api.post('/sales/quotations', data),
  updateQuotation: (id, data) => api.put(`/sales/quotations/${id}`, data),
  deleteQuotation: (id) => api.delete(`/sales/quotations/${id}`),
  sendQuotation: (id) => api.post(`/sales/quotations/${id}/send`),
  generateQuotationPDF: (id) => api.post(`/sales/quotations/${id}/generate-pdf`),

  // Follow-up services
  getFollowUps: (params) => api.get('/sales/followups', { params }),
  getFollowUpsSummary: (params) => api.get('/sales/followups/summary', { params }),
  getFollowUpAssignees: () => api.get('/sales/followup-assignees'),
  exportFollowUpsCsv: (params) => api.get('/sales/followups/export/csv', { params, responseType: 'blob' }),
  getFollowUp: (id) => api.get(`/sales/followups/${id}`),
  scheduleFollowUp: (data) => api.post('/sales/followups', data),
  updateFollowUp: (id, data) => api.put(`/sales/followups/${id}`, data),
  deleteFollowUp: (id) => api.delete(`/sales/followups/${id}`),

  // Dashboard services
  getSalesPlan: (days, signal) => api.get('/sales/dashboard/plan', { params: { days }, signal }),
  getDashboardStats: (params) => api.get('/sales/dashboard/stats', { params }),
  getDailySalesActivity: (params) => api.get('/sales/daily-activity', { params }),
  exportDailySalesActivityCsv: (params) => api.get('/sales/daily-activity/export/csv', { params, responseType: 'blob' }),
};
