import api from './api';

export const freelancerService = {
  // Admin / Manager Hub
  getFreelancers: (params) => api.get('/freelancers', { params }),
  getFreelancer: (id) => api.get(`/freelancers/${id}`),
  createFreelancer: (data) => api.post('/freelancers', data),
  updateFreelancer: (id, data) => api.put(`/freelancers/${id}`, data),
  deleteFreelancer: (id) => api.delete(`/freelancers/${id}`),
  resetPassword: (id, password) => api.post(`/freelancers/${id}/reset-password`, { password }),
  assignLeads: (freelancerId, leadIds) => api.post(`/freelancers/${freelancerId}/assign-leads`, { leadIds }),
  bulkAssignLeads: (freelancerId, leadIds) => api.post('/freelancers/bulk/assign-leads', { freelancerId, leadIds }),
  uploadDocument: (id, formData) =>
    api.post(`/freelancers/${id}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  verifyDocument: (id, docId, status, remarks = '') =>
    api.patch(`/freelancers/${id}/documents/${docId}/verify`, { status, remarks }),
  deleteDocument: (id, docId) => api.delete(`/freelancers/${id}/documents/${docId}`),
  createNda: (id) => api.post(`/freelancers/${id}/create-nda`),
  getPendingApprovals: () => api.get('/freelancers/approvals/pending'),
  reviewCommission: (leadId, action, amount) =>
    api.post(`/freelancers/approvals/${leadId}`, { action, amount }),
  recordPayout: (id, data) => api.post(`/freelancers/${id}/payouts`, data),

  // Self-service Freelancer Portal
  getMyDashboard: () => api.get('/freelancers/me/dashboard'),
  getMyLeads: (params) => api.get('/freelancers/me/leads', { params }),
  addMyLead: (data) => api.post('/freelancers/me/leads', data),
  importMyLeads: (leads) => api.post('/freelancers/me/leads/import', { leads }),
  updateMyLead: (leadId, data) => api.post(`/freelancers/me/leads/${leadId}/update`, data),
  uploadMyDocument: (formData) =>
    api.post('/freelancers/me/documents', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  updateMyBankDetails: (data) => api.put('/freelancers/me/bank-details', data),

  // Public Referral Capture
  getPublicForm: (code) => api.get(`/public/freelancer-form/${code}`),
  submitPublicLead: (code, data) => api.post(`/public/freelancer-form/${code}`, data),
};
