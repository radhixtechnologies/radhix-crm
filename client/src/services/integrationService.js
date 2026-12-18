import api from './api';

export const integrationService = {
  getSettings: () => api.get('/integrations'),
  updateSmtp: (data) => api.put('/integrations/smtp', data),
  testSmtp: (data) => api.post('/integrations/smtp/test', data),
  createApiKey: (name) => api.post('/integrations/api-keys', { name }),
  revokeApiKey: (keyId) => api.delete(`/integrations/api-keys/${keyId}`),
  exportWorkspace: () => api.get('/integrations/export-workspace', { responseType: 'blob' }),
};
