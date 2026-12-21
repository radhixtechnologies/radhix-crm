import api from './api';

export const launchService = {
  getPublicInfo: () => api.get('/launch/public/info'),
  submitDemoRequest: (data) => api.post('/launch/public/demo-request', data),
  reportClientError: (data) => api.post('/launch/client-error', data),

  getDemoDataStatus: () => api.get('/launch/demo-data/status'),
  seedDemoData: () => api.post('/launch/demo-data/seed'),
  clearDemoData: () => api.delete('/launch/demo-data/clear'),

  requestWorkspaceDeletion: (password, reason) =>
    api.post('/launch/dpdp/deletion-request', { password, reason }),

  submitSupportTicket: (data) => api.post('/launch/support-request', data),

  getOpsHealth: (params) => api.get('/launch/ops-health', { params }),
  replayWebhookLog: (id) => api.post(`/launch/ops-health/webhooks/${id}/replay`),
  sendTestSmtp: (email) => api.post('/launch/ops-health/test-smtp', { email }),
};
