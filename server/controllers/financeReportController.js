const Invoice = require('../models/Invoice');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Deal = require('../models/Deal');
const { applyTenantScope } = require('../utils/tenantHelper');

const withScope = (baseScope, extra = {}) => {
    const cleanBase = baseScope || {};
    const hasBase = Object.keys(cleanBase).length > 0;
    const hasExtra = extra && Object.keys(extra).length > 0;
    if (!hasBase) return hasExtra ? { ...extra } : {};
    if (!hasExtra) return { ...cleanBase };
    if (Array.isArray(cleanBase.$and)) {
        return { ...cleanBase, $and: [...cleanBase.$and, extra] };
    }
    return { $and: [cleanBase, extra] };
};

// Revenue Dashboard
exports.getRevenueDashboard = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateRange = {};
        if (startDate) dateRange.$gte = new Date(startDate);
        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            dateRange.$lte = end;
        }
        const invoiceDateFilter = Object.keys(dateRange).length ? { paymentDate: dateRange } : {};
        const expenseDateFilter = Object.keys(dateRange).length ? { date: dateRange } : {};

        const [invoiceScope, expenseScope] = await Promise.all([
            applyTenantScope({}, req.user, 'default'),
            applyTenantScope({}, req.user, 'default'),
        ]);

        // Total Revenue (paid invoices + collected portion of partially-paid invoices)
        const paidInvoices = await Invoice.find(withScope(invoiceScope, {
            status: { $in: ['paid', 'Paid', 'partially-paid'] },
            ...invoiceDateFilter
        }));
        const totalRevenue = paidInvoices.reduce((sum, inv) => {
            if (inv.status === 'partially-paid') return sum + (Number(inv.amountPaid) || 0);
            return sum + (Number(inv.total) || 0);
        }, 0);

        // Outstanding Revenue (unpaid & partially paid invoices)
        const unpaidInvoices = await Invoice.find(withScope(invoiceScope, {
            status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] }
        }));
        const outstandingRevenue = unpaidInvoices.reduce((sum, inv) => sum + Math.max(0, (inv.balanceDue ?? ((Number(inv.total) || 0) - (Number(inv.amountPaid) || 0)))), 0);

        // Total Expenses
        const expenses = await Expense.find(withScope(expenseScope, {
            status: { $in: ['paid', 'Paid', 'approved'] },
            ...expenseDateFilter
        }));
        const totalExpenses = expenses.reduce((sum, exp) => sum + (exp.total || exp.amount || 0), 0);

        // Profit
        const profit = totalRevenue - totalExpenses;

        // Revenue by Month (last 12 months)
        const trendRange = { ...dateRange };
        if (!trendRange.$gte) {
            const twelveMonthsAgo = new Date();
            twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 11, 1);
            twelveMonthsAgo.setHours(0, 0, 0, 0);
            trendRange.$gte = twelveMonthsAgo;
        }
        const [revenueByMonth, expensesByMonth] = await Promise.all([Invoice.aggregate([
            {
                $match: withScope(invoiceScope, {
                    status: 'paid',
                    paymentDate: trendRange,
                })
            },
            {
                $group: {
                    _id: {
                        year: { $year: '$paymentDate' },
                        month: { $month: '$paymentDate' }
                    },
                    revenue: { $sum: '$total' },
                    count: { $sum: 1 }
                }
            },
            {
                $sort: { '_id.year': 1, '_id.month': 1 }
            }
        ]), Expense.aggregate([
            {
                $match: withScope(expenseScope, {
                    status: { $in: ['paid', 'Paid'] },
                    date: trendRange,
                })
            },
            {
                $group: {
                    _id: { year: { $year: '$date' }, month: { $month: '$date' } },
                    expense: { $sum: { $ifNull: ['$total', '$amount'] } },
                }
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
        ])]);

        // Invoice Status Breakdown
        const invoiceMatch = Object.keys(invoiceScope).length ? [{ $match: invoiceScope }] : [];
        const invoiceStats = await Invoice.aggregate([
            ...invoiceMatch,
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    totalAmount: { $sum: '$total' }
                }
            }
        ]);

        const trendByMonth = new Map();
        const getTrendEntry = ({ year, month }) => {
            const key = `${year}-${month}`;
            if (!trendByMonth.has(key)) {
                trendByMonth.set(key, {
                    year,
                    monthNumber: month,
                    month: new Date(year, month - 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
                    income: 0,
                    expense: 0,
                });
            }
            return trendByMonth.get(key);
        };
        revenueByMonth.forEach(item => {
            getTrendEntry(item._id).income = item.revenue;
        });
        expensesByMonth.forEach(item => {
            getTrendEntry(item._id).expense = item.expense;
        });

        const incomeExpenseTrend = [...trendByMonth.values()]
            .sort((left, right) => left.year - right.year || left.monthNumber - right.monthNumber)
            .map(({ month, income, expense }) => ({ month, income, expense }));

        const legacySummary = {
            totalRevenue,
            outstandingRevenue,
            totalExpenses,
            profit,
            profitMargin: totalRevenue > 0 ? ((profit / totalRevenue) * 100).toFixed(2) : 0,
            revenueByMonth,
            invoiceStats,
            summary: {
                totalInvoices: paidInvoices.length + unpaidInvoices.length,
                paidInvoices: paidInvoices.length,
                unpaidInvoices: unpaidInvoices.length
            }
        };

        res.json({
            ...legacySummary,
            success: true,
            data: {
                ...legacySummary,
                invoices: { paid: totalRevenue, pending: outstandingRevenue, upcoming: outstandingRevenue },
                expenses: { total: totalExpenses },
                netProfit: profit,
                incomeExpenseTrend,
            },
        });
    } catch (error) {
        console.error('Error fetching revenue dashboard:', error);
        res.status(500).json({ message: 'Error fetching revenue dashboard', error: error.message });
    }
};

// Outstanding Invoices Report
exports.getOutstandingReport = async (req, res) => {
    try {
        const invoiceScope = await applyTenantScope({}, req.user, 'default');
        const outstandingInvoices = await Invoice.find(withScope(invoiceScope, {
            status: { $in: ['sent', 'pending', 'partially-paid', 'overdue'] },
            balanceDue: { $gt: 0 }
        }))
            .populate('client', 'company name email')
            .populate('createdBy', 'name')
            .sort({ dueDate: 1 });

        // Aging analysis
        const now = new Date();
        const aging = {
            current: [], // 0-30 days
            days30to60: [],
            days61to90: [],
            over90: []
        };

        outstandingInvoices.forEach(invoice => {
            const daysOverdue = Math.floor((now - new Date(invoice.dueDate)) / (1000 * 60 * 60 * 24));

            if (daysOverdue <= 30) {
                aging.current.push(invoice);
            } else if (daysOverdue <= 60) {
                aging.days30to60.push(invoice);
            } else if (daysOverdue <= 90) {
                aging.days61to90.push(invoice);
            } else {
                aging.over90.push(invoice);
            }
        });

        const agingSummary = {
            current: {
                count: aging.current.length,
                amount: aging.current.reduce((sum, inv) => sum + inv.balanceDue, 0)
            },
            days30to60: {
                count: aging.days30to60.length,
                amount: aging.days30to60.reduce((sum, inv) => sum + inv.balanceDue, 0)
            },
            days61to90: {
                count: aging.days61to90.length,
                amount: aging.days61to90.reduce((sum, inv) => sum + inv.balanceDue, 0)
            },
            over90: {
                count: aging.over90.length,
                amount: aging.over90.reduce((sum, inv) => sum + inv.balanceDue, 0)
            }
        };

        res.json({
            outstandingInvoices,
            aging,
            agingSummary,
            totalOutstanding: outstandingInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0)
        });
    } catch (error) {
        console.error('Error fetching outstanding report:', error);
        res.status(500).json({ message: 'Error fetching outstanding report', error: error.message });
    }
};

// Profit & Loss Report
exports.getProfitLossReport = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateFilter = {};
        if (startDate && endDate) {
            dateFilter.createdAt = {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            };
        }

        const [invoiceScope, expenseScope] = await Promise.all([
            applyTenantScope({}, req.user, 'default'),
            applyTenantScope({}, req.user, 'default'),
        ]);

        // Revenue
        const revenue = await Invoice.aggregate([
            {
                $match: withScope(invoiceScope, {
                    status: 'paid',
                    ...dateFilter
                })
            },
            {
                $group: {
                    _id: null,
                    totalRevenue: { $sum: '$total' },
                    count: { $sum: 1 }
                }
            }
        ]);

        // Expenses by Category
        const expensesByCategory = await Expense.aggregate([
            {
                $match: withScope(expenseScope, {
                    status: { $in: ['paid', 'Paid'] },
                    ...dateFilter
                })
            },
            {
                $group: {
                    _id: '$category',
                    totalAmount: { $sum: { $ifNull: ['$total', '$amount'] } },
                    count: { $sum: 1 }
                }
            },
            {
                $sort: { totalAmount: -1 }
            }
        ]);

        const totalRevenue = revenue[0]?.totalRevenue || 0;
        const totalExpenses = expensesByCategory.reduce((sum, cat) => sum + cat.totalAmount, 0);
        const grossProfit = totalRevenue;
        const netProfit = totalRevenue - totalExpenses;

        res.json({
            revenue: {
                total: totalRevenue,
                invoiceCount: revenue[0]?.count || 0
            },
            expenses: {
                total: totalExpenses,
                byCategory: expensesByCategory
            },
            grossProfit,
            netProfit,
            profitMargin: totalRevenue > 0 ? ((netProfit / totalRevenue) * 100).toFixed(2) : 0
        });
    } catch (error) {
        console.error('Error fetching P&L report:', error);
        res.status(500).json({ message: 'Error fetching P&L report', error: error.message });
    }
};

// Revenue by Sales Rep
exports.getRevenueBySalesRep = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateFilter = {};
        if (startDate && endDate) {
            dateFilter.createdAt = {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            };
        }

        const invoiceScope = await applyTenantScope({}, req.user, 'default');

        // Get deals with paid invoices
        const paidInvoices = await Invoice.find(withScope(invoiceScope, {
            status: 'paid',
            ...dateFilter
        })).populate('relatedDeal');

        // Group by sales rep
        const revenueByRep = {};

        for (const invoice of paidInvoices) {
            if (invoice.relatedDeal && invoice.relatedDeal.assignedTo) {
                const repId = invoice.relatedDeal.assignedTo.toString();

                if (!revenueByRep[repId]) {
                    revenueByRep[repId] = {
                        salesRep: invoice.relatedDeal.assignedTo,
                        revenue: 0,
                        deals: 0,
                        invoices: 0
                    };
                }

                revenueByRep[repId].revenue += invoice.total;
                revenueByRep[repId].invoices += 1;
            }
        }

        const result = Object.values(revenueByRep);

        // Populate sales rep details
        for (const rep of result) {
            const deal = await Deal.findOne(await applyTenantScope({ assignedTo: rep.salesRep }, req.user, 'deal')).populate('assignedTo', 'name email');
            if (deal && deal.assignedTo) {
                rep.salesRepName = deal.assignedTo.name;
                rep.salesRepEmail = deal.assignedTo.email;
            }
        }

        res.json(result.sort((a, b) => b.revenue - a.revenue));
    } catch (error) {
        console.error('Error fetching revenue by sales rep:', error);
        res.status(500).json({ message: 'Error fetching revenue by sales rep', error: error.message });
    }
};

// Revenue by Product/Service
exports.getRevenueByProduct = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const dateFilter = {};
        if (startDate && endDate) {
            dateFilter.createdAt = {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            };
        }

        const invoiceScope = await applyTenantScope({}, req.user, 'default');
        const invoices = await Invoice.find(withScope(invoiceScope, {
            status: 'paid',
            ...dateFilter
        }));

        const productRevenue = {};

        invoices.forEach(invoice => {
            (invoice.items || []).forEach(item => {
                if (!productRevenue[item.name]) {
                    productRevenue[item.name] = {
                        productName: item.name,
                        revenue: 0,
                        quantity: 0,
                        invoices: 0
                    };
                }

                productRevenue[item.name].revenue += (item.amount || 0);
                productRevenue[item.name].quantity += (item.quantity || 0);
                productRevenue[item.name].invoices += 1;
            });
        });

        const result = Object.values(productRevenue).sort((a, b) => b.revenue - a.revenue);

        res.json(result);
    } catch (error) {
        console.error('Error fetching revenue by product:', error);
        res.status(500).json({ message: 'Error fetching revenue by product', error: error.message });
    }
};

// Cash Flow Forecast
exports.getCashFlowForecast = async (req, res) => {
    try {
        const months = Math.max(1, Math.min(36, parseInt(req.query.months, 10) || 3));

        const today = new Date();
        const futureDate = new Date();
        futureDate.setMonth(futureDate.getMonth() + months);

        const [invoiceScope, expenseScope] = await Promise.all([
            applyTenantScope({}, req.user, 'default'),
            applyTenantScope({}, req.user, 'default'),
        ]);

        // Expected incoming payments (unpaid invoices due in next X months)
        const upcomingInvoices = await Invoice.find(withScope(invoiceScope, {
            status: { $in: ['sent', 'pending'] },
            dueDate: {
                $gte: today,
                $lte: futureDate
            }
        })).sort({ dueDate: 1 });

        const expectedIncome = upcomingInvoices.reduce((sum, inv) => sum + (inv.balanceDue || 0), 0);

        // Expected expenses (approved but unpaid)
        const upcomingExpenses = await Expense.find(withScope(expenseScope, {
            status: { $in: ['approved', 'Approved'] },
            expenseDate: {
                $gte: today,
                $lte: futureDate
            }
        }));

        const expectedExpenses = upcomingExpenses.reduce((sum, exp) => sum + (exp.total || exp.amount || 0), 0);

        // Current cash position (total paid - total expenses paid)
        const totalPaid = await Invoice.aggregate([
            { $match: withScope(invoiceScope, { status: 'paid' }) },
            { $group: { _id: null, total: { $sum: '$total' } } }
        ]);

        const totalExpensesPaid = await Expense.aggregate([
            { $match: withScope(expenseScope, { status: { $in: ['paid', 'Paid'] } }) },
            { $group: { _id: null, total: { $sum: { $ifNull: ['$total', '$amount'] } } } }
        ]);

        const currentCash = (totalPaid[0]?.total || 0) - (totalExpensesPaid[0]?.total || 0);
        const projectedCash = currentCash + expectedIncome - expectedExpenses;

        res.json({
            currentCash,
            expectedIncome,
            expectedExpenses,
            projectedCash,
            upcomingInvoices: upcomingInvoices.map(inv => ({
                invoiceNumber: inv.invoiceNumber,
                amount: inv.balanceDue,
                dueDate: inv.dueDate,
                client: inv.client
            })),
            upcomingExpenses: upcomingExpenses.map(exp => ({
                expenseNumber: exp.expenseNumber,
                amount: exp.amount,
                category: exp.category,
                expenseDate: exp.expenseDate
            }))
        });
    } catch (error) {
        console.error('Error fetching cash flow forecast:', error);
        res.status(500).json({ message: 'Error fetching cash flow forecast', error: error.message });
    }
};
