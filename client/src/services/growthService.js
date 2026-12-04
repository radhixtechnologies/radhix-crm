import api from './api';

export const growthService = {
  getRoutingConfig: () => api.get('/sales/lead-routing/config'),
  updateRoutingConfig: (data) => api.put('/sales/lead-routing/config', data),
  testRoutingWebhook: (data) => api.post('/sales/lead-routing/test-webhook', data),
  shareQuotationLink: (quotationId) => api.post(`/sales/quotations/${quotationId}/share-link`),
  convertQuotationToInvoice: (quotationId) => api.post(`/sales/quotations/${quotationId}/convert-to-invoice`),
  getPublicQuotation: (token) => api.get(`/public/quotations/${token}`),
  respondPublicQuotation: (token, data) => api.post(`/public/quotations/${token}/respond`, data),
  getWhatsAppThreads: (params = {}) => api.get('/marketing/whatsapp/inbox/threads', { params }),
  getWhatsAppThreadMessages: (phone) =>
    api.get(`/marketing/whatsapp/inbox/messages/${encodeURIComponent(phone)}`),
  sendWhatsAppReply: (data) => api.post('/marketing/whatsapp/inbox/send', data),
  simulateWhatsAppReply: (data) => api.post('/marketing/whatsapp/inbox/simulate-reply', data),
  getAuditLogs: (params = {}) => api.get('/employees/activity-logs', { params }),
  getPublicBookingConfig: (vertical = '', params = {}) =>
    api.get(vertical ? `/industry-automation/public/book/${encodeURIComponent(vertical)}` : '/industry-automation/public/book', { params }),
  submitPublicBooking: (data) => api.post('/industry-automation/public/book', data),
  getIndustryAutomationDashboard: (params = {}) => api.get('/industry-automation/dashboard', { params }),
  updateIndustryBookingStatus: (id, status) => api.patch(`/industry-automation/bookings/${id}/status`, { status }),
  runIndustryRetentionNow: () => api.post('/industry-automation/retention/run'),
};

export default growthService;
