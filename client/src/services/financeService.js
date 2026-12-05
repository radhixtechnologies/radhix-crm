import api, { SERVER_ORIGIN } from './api';

export const resolveServerOrigin = () => SERVER_ORIGIN;

const downloadWithAuth = async (pathOrUrl, fallbackName = 'document.pdf', openInline = false) => {
  const raw = String(pathOrUrl || '').trim();
  if (!raw) return;
  const relativePath = raw.startsWith('http')
    ? raw
    : raw.startsWith('/api/')
      ? raw.slice(4)
      : raw.startsWith('/')
        ? raw
        : `/${raw}`;

  const response = await api.get(relativePath, { responseType: 'blob' });
  const blobUrl = window.URL.createObjectURL(response.data);
  if (openInline) {
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 60000);
    return;
  }
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
};

export const financeService = {
  // Client services (for invoice creation) - returns ALL clients without pagination
  getClients: (params) => {
    // Remove pagination params to ensure we get all clients
    const { page: _page, limit: _limit, ...otherParams } = params || {};
    return api.get('/finance/clients', { params: otherParams });
  },

  // Invoice services
  getInvoices: (params) => api.get('/finance/invoices', { params }),
  getInvoice: (id) => api.get(`/finance/invoices/${id}`),
  createInvoice: (data) => api.post('/finance/invoices', data),
  createInvoiceFromDeal: (dealId) => api.post(`/finance/invoices/from-deal/${dealId}`),
  parseInvoicePDF: (formData) => api.post('/finance/invoices/parse-pdf', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  }),
  importInvoicePDF: (payload) => {
    const isFormData = typeof FormData !== 'undefined' && payload instanceof FormData;
    return api.post('/finance/invoices/import-pdf', payload, isFormData ? {
      headers: { 'Content-Type': 'multipart/form-data' },
    } : undefined);
  },
  updateInvoice: (id, data) => api.put(`/finance/invoices/${id}`, data),
  deleteInvoice: (id) => api.delete(`/finance/invoices/${id}`),
  generateInvoicePDF: (id) => api.post(`/finance/invoices/${id}/generate-pdf`),
  sendInvoiceEmail: (id) => api.post(`/finance/invoices/${id}/send-email`),
  updateInvoiceStatus: (id, status) => api.put(`/finance/invoices/${id}/status`, { status }),

  // Expense services
  getExpenses: (params) => api.get('/finance/expenses', { params }),
  getExpense: (id) => api.get(`/finance/expenses/${id}`),
  createExpense: (data) => api.post('/finance/expenses', data),
  updateExpense: (id, data) => api.put(`/finance/expenses/${id}`, data),
  deleteExpense: (id) => api.delete(`/finance/expenses/${id}`),

  // Payroll services
  getPayrolls: (params) => api.get('/finance/payroll', { params }),
  getPayroll: (id) => api.get(`/finance/payroll/${id}`),
  generatePayroll: (data) => api.post('/finance/payroll', data),
  updatePayroll: (id, data) => api.put(`/finance/payroll/${id}`, data),
  generatePayrollPDF: (id) => api.post(`/finance/payroll/${id}/generate-pdf`),
  downloadPayslip: (id) => downloadWithAuth(`/finance/payroll/${id}/download`, `payslip-${id}.pdf`, true),

  // Report services
  exportInvoices: (params) => {
    const queryString = new URLSearchParams(params).toString();
    return downloadWithAuth(`/finance/reports/invoices?${queryString}`, 'invoices-report.csv', false);
  },
  exportExpenses: (params) => {
    const queryString = new URLSearchParams(params).toString();
    return downloadWithAuth(`/finance/reports/expenses?${queryString}`, 'expenses-report.csv', false);
  },
  exportPayroll: (params) => {
    const queryString = new URLSearchParams(params).toString();
    return downloadWithAuth(`/finance/reports/payroll?${queryString}`, 'payroll-report.csv', false);
  },
  getFinancialSummary: (params) => api.get('/finance/reports/summary', { params }),
  getExpenseStats: (params) => api.get('/finance/reports/expense-stats', { params }),

  // Reminder services
  getReminders: (params) => api.get('/finance/reminders', { params }),
  createReminder: (data) => api.post('/finance/reminders', data),
  sendReminder: (id) => api.post(`/finance/reminders/${id}/send`),
  deleteReminder: (id) => api.delete(`/finance/reminders/${id}`),

  // Payroll employees service
  getPayrollEmployees: () => api.get('/finance/payroll/employees'),

  // Salary Slip services
  getSalarySlips: (params) => api.get('/finance/salary-slips', { params }),
  getSalarySlip: (id) => api.get(`/finance/salary-slips/${id}`),
  getSalarySlipCalculation: (employeeId, month, year) => api.get(`/finance/salary-slips/calculate/${employeeId}/${month}/${year}`),
  createSalarySlip: (data) => api.post('/finance/salary-slips', data),
  deleteSalarySlip: (id) => api.delete(`/finance/salary-slips/${id}`),
  updateSalarySlipStatus: (id, status) => api.put(`/finance/salary-slips/${id}/status`, { status }),
  sendSalarySlipEmail: (id) => api.post(`/finance/salary-slips/${id}/send-email`),
  downloadSalarySlip: (pdfUrl) => downloadWithAuth(pdfUrl, 'salary-slip.pdf', true),

  // Salary Structure services
  getSalaryStructures: (params) => api.get('/finance/salary-structures', { params }),
  getSalaryStructure: (id) => api.get(`/finance/salary-structures/${id}`),
  getSalaryStructureByEmployee: (employeeId) => api.get(`/finance/salary-structures/employee/${employeeId}`),
  createSalaryStructure: (data) => api.post('/finance/salary-structures', data),
  updateSalaryStructure: (id, data) => api.put(`/finance/salary-structures/${id}`, data),
  deleteSalaryStructure: (id) => api.delete(`/finance/salary-structures/${id}`),

  // Tax services
  getTaxes: (params) => api.get('/finance/taxes', { params }),
  getTax: (id) => api.get(`/finance/taxes/${id}`),
  createTax: (data) => api.post('/finance/taxes', data),
  updateTax: (id, data) => api.put(`/finance/taxes/${id}`, data),
  deleteTax: (id) => api.delete(`/finance/taxes/${id}`),
};
