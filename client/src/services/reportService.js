import api from './api';

export const reportService = {
    workbook: (type, params) => {
        const path = { sales: 'sales/performance', leads: 'leads/conversion', marketing: 'marketing/roi', team: 'team', invoices: 'invoices' }[type];
        return api.get('/reports/' + path, { params: { ...params, format: 'xlsx' }, responseType: 'blob' });
    },
    team: params => api.get('/reports/team', { params }),
    invoices: params => api.get('/reports/invoices', { params }),
    // Sales Reports
    getSalesPerformance: (params) => api.get('/reports/sales/performance', { params }),

    // Lead Reports
    getLeadConversion: (params) => api.get('/reports/leads/conversion', { params }),

    // Marketing Reports
    getMarketingROI: (params) => api.get('/reports/marketing/roi', { params }),

    // Existing Leave Reports (if migrated or referenced)
    getLeaveSummary: () => api.get('/reports/leaves/summary'),
    getMonthlyLeaveReport: (year, month) => api.get(`/reports/leaves/monthly?year=${year}&month=${month}`),
};
