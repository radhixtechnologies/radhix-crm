import api from './api';

export const dashboardService = {
  // Super Admin Dashboard APIs
  getSuperAdminOverview: () => api.get('/dashboard/superadmin/overview'),
  getHRMInsights: () => api.get('/dashboard/superadmin/hrm'),
  getAttendanceOverview: () => api.get('/dashboard/superadmin/attendance'),
  getSalesSummary: () => api.get('/dashboard/superadmin/sales'),
  getFinanceSummary: () => api.get('/dashboard/superadmin/finance'),
  getNotifications: () => api.get('/dashboard/superadmin/notifications'),
  getActivityLog: (params) => api.get('/dashboard/superadmin/activity', { params }),
  getSuperAdminCashflow: (params) => api.get('/dashboard/superadmin/cashflow', { params }),
  recordDealPayment: (data) => api.post('/dashboard/superadmin/cashflow/deal-payment', data),
  deleteDealPayment: (id) => api.delete(`/dashboard/superadmin/cashflow/deal-payment/${id}`),
  createCashflowExpense: (data) => api.post('/dashboard/superadmin/cashflow/expenses', data),
  repeatCashflowExpense: (id, data) => api.post(`/dashboard/superadmin/cashflow/expenses/${id}/repeat`, data),
  updateCashflowExpense: (id, data) => api.put(`/dashboard/superadmin/cashflow/expenses/${id}`, data),
  updateCashflowExpenseStatus: (id, status) => api.patch(`/dashboard/superadmin/cashflow/expenses/${id}/status`, { status }),
  deleteCashflowExpense: (id) => api.delete(`/dashboard/superadmin/cashflow/expenses/${id}`),
};

