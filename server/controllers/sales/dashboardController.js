const Lead = require('../../models/Lead');
const Deal = require('../../models/Deal');
const Client = require('../../models/Client');
const Activity = require('../../models/Activity');
const FollowUp = require('../../models/FollowUp');
const Employee = require('../../models/Employee');
const User = require('../../models/User');
const { getIstDayRange } = require('../../utils/followUpSync');
const {
    applyTenantScope,
    isSuperAdminUser,
    resolveOwnAssigneeIds,
} = require('../../utils/tenantHelper');
const mongoose = require('mongoose');

let Quotation;
let Proposal;
try {
    Quotation = require('../../models/Quotation');
    Proposal = require('../../models/Proposal');
} catch (error) {
    console.warn('Quotation/Proposal models unavailable; dashboard document metrics will be zero.');
}

const withScope = (baseScope, extra = {}) => {
    const cleanBase = baseScope || {};
    const hasExtra = extra && Object.keys(extra).length > 0;
    const hasBase = Object.keys(cleanBase).length > 0;
    if (!hasBase) return hasExtra ? { ...extra } : {};
    if (!hasExtra) return { ...cleanBase };
    if (Array.isArray(cleanBase.$and)) {
        return { ...cleanBase, $and: [...cleanBase.$and, extra] };
    }
    return { $and: [cleanBase, extra] };
};

exports.getDashboardStats = async (req, res) => {
    try {
        const { startDate, endDate, period = '30' } = req.query;

        // Calculate date range (avoid mutating date instance)
        const daysAgo = parseInt(period, 10) || 30;
        const periodStart = startDate ? new Date(startDate) : new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
        const periodEnd = endDate ? new Date(endDate) : new Date();
        const dateFilter = {
            $gte: periodStart,
            $lte: periodEnd
        };

        const currentYear = new Date().getFullYear();
        const firstDayCurrentMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
        const firstDayLastMonth = new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1);
        const lastDayLastMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 0);

        const isManager = isSuperAdminUser(req.user);
        const { ownUserId, assigneeIds } = isManager
            ? { ownUserId: null, assigneeIds: [] }
            : await resolveOwnAssigneeIds(req.user);

        const ownOwnerOrCreator = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { assignedTo: { $in: assigneeIds } };

        const ownActivityFilter = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { participants: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { $or: [{ assignedTo: { $in: assigneeIds } }, { participants: { $in: assigneeIds } }] };

        let [
            leadScope,
            clientScope,
            dealScope,
            activityScope,
            followUpScope,
            employeeScope,
            proposalScope,
            quotationScope,
        ] = await Promise.all([
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'lead'),
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'client'),
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'deal'),
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'default'),
            applyTenantScope({}, req.user, 'followup'),
            applyTenantScope({ department: { $regex: /sales/i }, status: 'active', deletedAt: null }, req.user, 'employee'),
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'proposal'),
            applyTenantScope({ isDeleted: { $ne: true } }, req.user, 'quotation'),
        ]);

        if (!isManager) {
            leadScope = withScope(leadScope, ownOwnerOrCreator);
            clientScope = withScope(clientScope, ownOwnerOrCreator);
            dealScope = withScope(dealScope, ownOwnerOrCreator);
            activityScope = withScope(activityScope, ownActivityFilter);
            followUpScope = withScope(followUpScope, ownOwnerOrCreator);

            const ownDealIds = await Deal.find(dealScope).distinct('_id');
            const dealCond = ownDealIds.length > 0 ? [{ deal: { $in: ownDealIds } }] : [];

            proposalScope = withScope(proposalScope, {
                $or: [
                    ...(ownUserId ? [{ proposalOwner: ownUserId }, { createdBy: ownUserId }] : []),
                    ...dealCond,
                ].length > 0
                    ? [
                        ...(ownUserId ? [{ proposalOwner: ownUserId }, { createdBy: ownUserId }] : []),
                        ...dealCond,
                    ]
                    : [{ _id: null }],
            });

            quotationScope = withScope(quotationScope, {
                $or: [
                    ...(ownUserId ? [{ createdBy: ownUserId }] : []),
                    ...dealCond,
                ].length > 0
                    ? [
                        ...(ownUserId ? [{ createdBy: ownUserId }] : []),
                        ...dealCond,
                    ]
                    : [{ _id: null }],
            });
        }

        // Run all independent queries in parallel using Promise.all
        const [
            totalLeads,
            totalClients,
            totalDeals,
            wonDeals,
            lostDealsCount,
            convertedLeads,
            followUpsPending,
            pipelineByStage,
            monthlyRevenue,
            leadsBySource,
            recentLeads,
            recentDeals,
            upcomingActivities,
            currentMonthLeads,
            currentMonthRevenue,
            lastMonthLeads,
            lastMonthRevenue,
            closedDealsWithDates,
            topDeals,
            totalProposals,
            acceptedProposals,
            totalQuotations,
            acceptedQuotations,
        ] = await Promise.all([
            Lead.countDocuments(leadScope),
            Client.countDocuments(clientScope),
            Deal.countDocuments(dealScope),
            Deal.find(withScope(dealScope, { stage: 'closed-won' })).select('value').lean(),
            Deal.countDocuments(withScope(dealScope, { stage: 'closed-lost' })),
            Lead.countDocuments(withScope(leadScope, {
                $or: [{ convertedToClient: { $ne: null } }, { convertedToContact: { $ne: null } }],
            })),
            Activity.countDocuments(withScope(activityScope, {
                status: 'scheduled',
            })),
            Deal.aggregate([
                { $match: dealScope },
                {
                    $group: {
                        _id: "$stage",
                        count: { $sum: 1 },
                        totalValue: { $sum: "$value" },
                        avgValue: { $avg: "$value" }
                    }
                },
                { $sort: { totalValue: -1 } }
            ]),
            Deal.aggregate([
                {
                    $match: withScope(dealScope, {
                        stage: 'closed-won',
                        updatedAt: {
                            $gte: new Date(`${currentYear}-01-01`),
                            $lte: new Date(`${currentYear}-12-31`)
                        }
                    })
                },
                {
                    $group: {
                        _id: {
                            month: { $month: "$updatedAt" },
                            year: { $year: "$updatedAt" }
                        },
                        revenue: { $sum: "$value" },
                        count: { $sum: 1 }
                    }
                },
                { $sort: { "_id.year": 1, "_id.month": 1 } }
            ]),
            Lead.aggregate([
                { $match: leadScope },
                {
                    $group: {
                        _id: "$source",
                        count: { $sum: 1 },
                        converted: {
                            $sum: {
                                $cond: [
                                    {
                                        $or: [
                                            { $ne: ["$convertedToClient", null] },
                                            { $ne: ["$convertedToContact", null] }
                                        ]
                                    },
                                    1,
                                    0
                                ]
                            }
                        }
                    }
                },
                { $sort: { count: -1 } }
            ]),
            Lead.find(leadScope)
                .sort({ createdAt: -1 })
                .limit(10)
                .select('name status createdAt company email phone source leadTemperature value currency')
                .lean(),
            Deal.find(dealScope)
                .sort({ updatedAt: -1 })
                .limit(10)
                .populate('client', 'name email')
                .populate('contact', 'firstName lastName email')
                .select('title value stage updatedAt client contact probability currency')
                .lean(),
            Activity.find(withScope(activityScope, {
                status: 'scheduled',
                scheduledAt: { $gte: new Date() },
            }))
                .sort({ scheduledAt: 1 })
                .limit(10)
                .populate({ path: 'assignedTo', select: 'user employeeId', populate: { path: 'user', select: 'name' } })
                .select('type subject scheduledAt status assignedTo relatedTo')
                .lean(),
            Lead.countDocuments(withScope(leadScope, {
                createdAt: { $gte: firstDayCurrentMonth },
            })),
            Deal.aggregate([
                {
                    $match: withScope(dealScope, {
                        stage: 'closed-won',
                        updatedAt: { $gte: firstDayCurrentMonth }
                    })
                },
                { $group: { _id: null, total: { $sum: "$value" } } }
            ]),
            Lead.countDocuments(withScope(leadScope, {
                createdAt: { $gte: firstDayLastMonth, $lte: lastDayLastMonth },
            })),
            Deal.aggregate([
                {
                    $match: withScope(dealScope, {
                        stage: 'closed-won',
                        updatedAt: { $gte: firstDayLastMonth, $lte: lastDayLastMonth }
                    })
                },
                { $group: { _id: null, total: { $sum: "$value" } } }
            ]),
            Deal.find(withScope(dealScope, {
                stage: { $in: ['closed-won', 'closed-lost'] },
                createdAt: { $exists: true },
                updatedAt: { $exists: true }
            })).select('createdAt updatedAt').lean(),
            Deal.find(withScope(dealScope, {
                stage: 'closed-won',
            }))
                .sort({ value: -1 })
                .limit(5)
                .populate('client', 'name')
                .select('title value client updatedAt')
                .lean(),
            Proposal ? Proposal.countDocuments(proposalScope) : Promise.resolve(0),
            Proposal ? Proposal.countDocuments(withScope(proposalScope, { status: 'accepted' })) : Promise.resolve(0),
            Quotation ? Quotation.countDocuments(quotationScope) : Promise.resolve(0),
            Quotation ? Quotation.countDocuments(withScope(quotationScope, { status: 'accepted' })) : Promise.resolve(0),
        ]);

        const wonDealsCount = wonDeals.length;
        const totalRevenue = wonDeals.reduce((sum, deal) => sum + (deal.value || 0), 0);
        const totalClosed = wonDealsCount + lostDealsCount;

        // Win Rate
        const winRate = totalClosed > 0 ? Math.round((wonDealsCount / totalClosed) * 100) : 0;

        // Average Deal Size
        const averageDealSize = wonDealsCount > 0 ? Math.round(totalRevenue / wonDealsCount) : 0;

        // Conversion Rate (Leads to Deals)
        const conversionRate = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

        const currentRevenue = currentMonthRevenue[0]?.total || 0;
        const lastRevenue = lastMonthRevenue[0]?.total || 0;

        // Calculate Changes
        const leadsChange = lastMonthLeads > 0
            ? Math.round(((currentMonthLeads - lastMonthLeads) / lastMonthLeads) * 100)
            : currentMonthLeads > 0 ? 100 : 0;

        const revenueChange = lastRevenue > 0
            ? Math.round(((currentRevenue - lastRevenue) / lastRevenue) * 100)
            : currentRevenue > 0 ? 100 : 0;

        // Deal Velocity
        let avgDaysToClose = 0;
        if (closedDealsWithDates.length > 0) {
            const totalDays = closedDealsWithDates.reduce((sum, deal) => {
                const days = Math.floor((new Date(deal.updatedAt) - new Date(deal.createdAt)) / (1000 * 60 * 60 * 24));
                return sum + days;
            }, 0);
            avgDaysToClose = Math.round(totalDays / closedDealsWithDates.length);
        }

        // Follow-up SLA & Employee Calling Metrics
        const { start: istTodayStart, next: istTodayEnd } = getIstDayRange();
        const staleCutoff = new Date(Date.now() - 48 * 3600000);
        const [
            fuDueToday,
            fuOverdue,
            fuUpcoming,
            fuCompletedToday,
            staleLeads48h,
            salesEmployees,
            leadStatsByEmp,
            fuStatsByEmp,
        ] = await Promise.all([
            FollowUp.countDocuments(withScope(followUpScope, { status: 'pending', scheduledDate: { $gte: istTodayStart, $lt: istTodayEnd } })),
            FollowUp.countDocuments(withScope(followUpScope, {
                $or: [
                    { status: 'overdue' },
                    { status: 'pending', scheduledDate: { $lt: istTodayStart } },
                ],
            })),
            FollowUp.countDocuments(withScope(followUpScope, { status: 'pending', scheduledDate: { $gte: istTodayEnd } })),
            FollowUp.countDocuments(withScope(followUpScope, { status: 'completed', completedAt: { $gte: istTodayStart, $lt: istTodayEnd } })),
            Lead.countDocuments(withScope(leadScope, {
                status: { $nin: ['converted', 'lost'] },
                $or: [
                    { lastActivityDate: null },
                    { lastActivityDate: { $lt: staleCutoff } },
                ],
            })),
            isManager
                ? Employee.find(employeeScope)
                    .select('user employeeId department designation')
                    .populate('user', 'name email')
                    .lean()
                : Promise.resolve([]),
            isManager
                ? Lead.aggregate([
                    { $match: withScope(leadScope, { assignedTo: { $ne: null } }) },
                    {
                        $group: {
                            _id: '$assignedTo',
                            assignedLeads: { $sum: 1 },
                            contactedToday: {
                                $sum: {
                                    $cond: [{ $gte: ['$lastActivityDate', istTodayStart] }, 1, 0],
                                },
                            },
                            convertedLeads: {
                                $sum: {
                                    $cond: [
                                        {
                                            $or: [
                                                { $eq: ['$status', 'converted'] },
                                                { $ne: ['$convertedToClient', null] },
                                            ],
                                        },
                                        1,
                                        0,
                                    ],
                                },
                            },
                        },
                    },
                ])
                : Promise.resolve([]),
            isManager
                ? FollowUp.aggregate([
                    { $match: withScope(followUpScope, { assignedTo: { $ne: null } }) },
                    {
                        $group: {
                            _id: '$assignedTo',
                            openFollowUps: {
                                $sum: { $cond: [{ $in: ['$status', ['pending', 'overdue']] }, 1, 0] },
                            },
                            dueToday: {
                                $sum: {
                                    $cond: [
                                        {
                                            $and: [
                                                { $eq: ['$status', 'pending'] },
                                                { $gte: ['$scheduledDate', istTodayStart] },
                                                { $lt: ['$scheduledDate', istTodayEnd] },
                                            ],
                                        },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            overdue: {
                                $sum: {
                                    $cond: [
                                        {
                                            $or: [
                                                { $eq: ['$status', 'overdue'] },
                                                { $and: [{ $eq: ['$status', 'pending'] }, { $lt: ['$scheduledDate', istTodayStart] }] },
                                            ],
                                        },
                                        1,
                                        0,
                                    ],
                                },
                            },
                            completedFollowUps: {
                                $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] },
                            },
                        },
                    },
                ])
                : Promise.resolve([]),
        ]);

        const leadStatMap = new Map(leadStatsByEmp.map((row) => [String(row._id), row]));
        const fuStatMap = new Map(fuStatsByEmp.map((row) => [String(row._id), row]));
        const employeeCallingStats = isManager
            ? salesEmployees
                .map((emp) => {
                    const l = leadStatMap.get(String(emp._id)) || {};
                    const f = fuStatMap.get(String(emp._id)) || {};
                    return {
                        employeeId: String(emp._id),
                        name: emp.user?.name || emp.employeeId || 'Team Member',
                        department: emp.department || 'Sales',
                        assignedLeads: l.assignedLeads || 0,
                        contactedToday: l.contactedToday || 0,
                        convertedLeads: l.convertedLeads || 0,
                        openFollowUps: f.openFollowUps || 0,
                        dueToday: f.dueToday || 0,
                        overdue: f.overdue || 0,
                        completedFollowUps: f.completedFollowUps || 0,
                    };
                })
                .sort((a, b) => (b.dueToday + b.overdue + b.assignedLeads) - (a.dueToday + a.overdue + a.assignedLeads))
            : [];

        // Real tenant leaderboard ONLY for managers/admins; individual salespersons never see peer numbers
        let leaderboard = [];
        if (isManager) {
            const rawLeaders = await Deal.aggregate([
                { $match: withScope(dealScope, { stage: 'closed-won', assignedTo: { $ne: null } }) },
                {
                    $group: {
                        _id: '$assignedTo',
                        dealsClosed: { $sum: 1 },
                        revenue: { $sum: { $ifNull: ['$value', 0] } },
                    },
                },
                { $sort: { revenue: -1, dealsClosed: -1 } },
                { $limit: 8 },
            ]);

            if (rawLeaders.length > 0) {
                const repIds = rawLeaders.map((row) => row._id).filter(Boolean);
                const [empDocs, userDocs] = await Promise.all([
                    Employee.find({ _id: { $in: repIds } })
                        .populate('user', 'name')
                        .select('user designation department')
                        .lean(),
                    User.find({ _id: { $in: repIds } })
                        .select('name')
                        .lean(),
                ]);
                const empMap = new Map(empDocs.map((e) => [String(e._id), e]));
                const userMap = new Map(userDocs.map((u) => [String(u._id), u]));

                leaderboard = rawLeaders.map((row, index) => {
                    const key = String(row._id);
                    const emp = empMap.get(key);
                    const usr = userMap.get(key);
                    return {
                        rank: index + 1,
                        name: emp?.user?.name || usr?.name || 'Sales Rep',
                        role: emp?.designation || emp?.department || 'Sales',
                        dealsClosed: row.dealsClosed || 0,
                        revenue: row.revenue || 0,
                        targetAchievement: totalRevenue > 0 ? Math.round(((row.revenue || 0) / totalRevenue) * 100) : 0,
                    };
                });
            }
        }

        const followUpMetrics = {
            totalOpen: fuDueToday + fuOverdue + fuUpcoming,
            dueToday: fuDueToday,
            overdue: fuOverdue,
            upcoming: fuUpcoming,
            completedToday: fuCompletedToday,
            staleLeads48h,
        };

        const stageMap = new Map((pipelineByStage || []).map((s) => [s._id, s]));
        const stageDefs = [
            { key: 'new-deal', name: '1. New Deals', colorGradient: 'linear-gradient(90deg, #6366f1 0%, #818cf8 100%)', widthPercent: 100 },
            { key: 'proposal', name: '2. Proposal Presented', colorGradient: 'linear-gradient(90deg, #4f46e5 0%, #6366f1 100%)', widthPercent: 82 },
            { key: 'quotation', name: '3. Quotation Sent', colorGradient: 'linear-gradient(90deg, #7c3aed 0%, #a855f7 100%)', widthPercent: 64 },
            { key: 'negotiation', name: '4. In Negotiation', colorGradient: 'linear-gradient(90deg, #0d9488 0%, #14b8a6 100%)', widthPercent: 48 },
            { key: 'closed-won', name: '5. Closed Won Revenue', colorGradient: 'linear-gradient(90deg, #059669 0%, #10b981 100%)', widthPercent: 32 },
        ];
        const totalPipelineCount = Math.max(totalDeals || 0, 1);
        const funnelStages = stageDefs.map((def, idx) => {
            const entry = stageMap.get(def.key) || { count: 0, totalValue: 0 };
            const prevEntry = idx > 0 ? (stageMap.get(stageDefs[idx - 1].key) || { count: 0 }) : null;
            const shareRate = totalDeals > 0 ? Math.round(((entry.count || 0) / totalPipelineCount) * 100) : 0;
            const dropRate = prevEntry && (prevEntry.count || 0) > (entry.count || 0)
                ? Math.round((((prevEntry.count || 0) - (entry.count || 0)) / Math.max(prevEntry.count || 0, 1)) * 100)
                : 0;
            return {
                id: def.key,
                name: def.name,
                count: entry.count || 0,
                value: entry.totalValue || 0,
                conversionRate: def.key === 'closed-won' ? winRate : shareRate,
                dropRate,
                avgDays: def.key === 'closed-won' && avgDaysToClose > 0 ? `${avgDaysToClose} Days` : '—',
                colorGradient: def.colorGradient,
                widthPercent: def.widthPercent,
            };
        });

        // ===== RESPONSE =====
        res.status(200).json({
            success: true,
            data: {
                kpis: {
                    totalLeads,
                    totalClients,
                    totalDeals,
                    convertedLeads,
                    wonDeals: wonDealsCount,
                    lostDeals: lostDealsCount,
                    totalRevenue,
                    winRate,
                    averageDealSize,
                    conversionRate,
                    followUpsPending: followUpMetrics.totalOpen || followUpsPending,
                    currentMonthLeads,
                    leadsChange,
                    currentMonthRevenue: currentMonthRevenue ?? currentRevenue ?? 0,
                    currentRevenue,
                    revenueChange,
                    avgDaysToClose,
                    totalProposals,
                    acceptedProposals,
                    proposalWinRate: totalProposals > 0 ? Math.round((acceptedProposals / totalProposals) * 100) : 0,
                    totalQuotations,
                    acceptedQuotations,
                    quotationWinRate: totalQuotations > 0 ? Math.round((acceptedQuotations / totalQuotations) * 100) : 0
                },
                pipeline: pipelineByStage,
                funnelStages,
                monthlyRevenue,
                leadsBySource,
                recentActivity: {
                    leads: recentLeads,
                    deals: recentDeals,
                    activities: upcomingActivities
                },
                topDeals,
                followUpMetrics,
                employeeCallingStats,
                leaderboard,
                isPersonalView: !isManager,
            }
        });
    } catch (error) {
        console.error('Error in getDashboardStats:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch dashboard statistics',
            error: error.message
        });
    }
};
