import api from './api';

export const proSuiteService = {
  // Field Sales GPS Check-In
  getFieldVisits: (params) => api.get('/field-visits', { params }),
  checkInFieldVisit: (data) => api.post('/field-visits/check-in', data),
  checkOutFieldVisit: (id, data) => api.post(`/field-visits/${id}/check-out`, data),
  exportFieldVisitsCsv: () => api.get('/field-visits/export/csv', { responseType: 'blob' }),

  // Sales Targets & Founder Morning Briefing
  getSalesTargets: (month) => api.get('/sales-targets', { params: { month } }),
  upsertSalesTarget: (data) => api.post('/sales-targets', data),
  getMorningBriefing: () => api.get('/sales-targets/morning-briefing'),
  updateBriefingSettings: (data) => api.put('/sales-targets/morning-briefing/settings', data),
  sendMorningBriefingNow: () => api.post('/sales-targets/morning-briefing/send-now'),

  // UPI QR & Payment Recovery Drip
  getPaymentRecoveryQueue: () => api.get('/payment-recovery'),
  updateRecoverySettings: (data) => api.put('/payment-recovery/settings', data),
  sendRecoveryReminder: (invoiceId, channel = 'email') =>
    api.post(`/payment-recovery/${invoiceId}/remind`, { channel }),

  // AI Lead Scoring & Business Copilot
  getLeadScores: (tier) => api.get('/ai-copilot/lead-scores', { params: tier ? { tier } : {} }),
  askCopilot: (question) => api.post('/ai-copilot/ask', { question }),
  generateDraft: (data) => api.post('/ai-copilot/draft', data),

  // Universal POS Billing & Thermal Receipt
  getPosCatalog: () => api.get('/pos/catalog'),
  getPosOrders: () => api.get('/pos/orders'),
  createPosOrder: (data) => api.post('/pos/orders', data),
  voidPosOrder: (id) => api.post(`/pos/orders/${id}/void`),

  // Real Estate Tower/Unit Availability Matrix
  getRealEstateMatrix: () => api.get('/real-estate/matrix'),
  createMatrixUnit: (data) => api.post('/real-estate/matrix/units', data),
  updateMatrixUnit: (id, data) => api.put(`/real-estate/matrix/units/${id}`, data),

  // Healthcare OPD Token Queue & Digital Rx Builder
  getClinicQueue: (date) => api.get('/clinic-queue', { params: date ? { date } : {} }),
  issueClinicToken: (data) => api.post('/clinic-queue/tokens', data),
  updateClinicTokenStatus: (id, data) => api.patch(`/clinic-queue/tokens/${id}/status`, data),
  saveClinicPrescription: (id, data) => api.put(`/clinic-queue/tokens/${id}/prescription`, data),
};
