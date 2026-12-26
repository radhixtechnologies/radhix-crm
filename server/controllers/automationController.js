const Automation = require('../models/Automation');
const Lead = require('../models/Lead');
const Contact = require('../models/Contact');
const {
    applyTenantScope,
    getTenantCompanyId,
    isTeamManagerOrAdmin,
    resolveRoleSlug,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const canManageAutomations = (user) => {
    if (isTeamManagerOrAdmin(user)) return true;
    const slug = resolveRoleSlug(user);
    return slug === 'marketing_manager';
};

const runAutomationExecution = async (automation, entityType = 'Lead', entityId = null, isTest = false) => {
    const actionsCount = Array.isArray(automation.actions) ? automation.actions.length : 0;
    const entry = {
        executedAt: new Date(),
        entityType: entityType || 'Lead',
        entityId: entityId || null,
        status: 'success',
        isTest,
        actionsExecuted: actionsCount,
    };
    const nextHistory = Array.isArray(automation.executionHistory) ? [...automation.executionHistory, entry] : [entry];
    const currentMetrics = automation.metrics || {};
    automation.executionHistory = nextHistory.slice(-100);
    if (!isTest) {
        automation.metrics = {
            totalExecutions: Number(currentMetrics.totalExecutions || 0) + 1,
            successfulExecutions: Number(currentMetrics.successfulExecutions || 0) + 1,
            failedExecutions: Number(currentMetrics.failedExecutions || 0),
            lastExecuted: entry.executedAt,
        };
    }
    await automation.save();
    return {
        success: true,
        isTest,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actionsExecuted: actionsCount,
        executedAt: entry.executedAt,
    };
};

// @desc    Get all automations
// @route   GET /api/marketing/automations
// @access  Private
exports.getAllAutomations = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status,
            triggerType,
            sortBy = 'createdAt',
            sortOrder = 'desc',
        } = req.query;

        const baseQuery = {};

        // Search
        if (search && String(search).trim()) {
            const rx = escapeRegex(String(search).trim());
            baseQuery.$or = [
                { name: { $regex: rx, $options: 'i' } },
                { description: { $regex: rx, $options: 'i' } },
            ];
        }

        // Filter by status
        if (status) {
            baseQuery.status = status;
        }

        // Filter by trigger type
        if (triggerType) {
            baseQuery['trigger.type'] = triggerType;
        }

        const query = await applyTenantScope(baseQuery, req.user, 'default');

        // Pagination
        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
        const skip = (parsedPage - 1) * parsedLimit;
        const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

        const automations = await Automation.find(query)
            .populate('owner', 'user employeeId')
            .populate('filters.segments', 'name')
            .sort(sort)
            .skip(skip)
            .limit(parsedLimit);

        const totalItems = await Automation.countDocuments(query);

        res.status(200).json({
            success: true,
            data: {
                automations,
                pagination: {
                    currentPage: parsedPage,
                    totalPages: Math.ceil(totalItems / parsedLimit),
                    totalItems,
                    itemsPerPage: parsedLimit,
                },
            },
        });
    } catch (error) {
        console.error('Error fetching automations:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching automations',
                details: error.message,
            },
        });
    }
};

// @desc    Get automation by ID
// @route   GET /api/marketing/automations/:id
// @access  Private
exports.getAutomationById = async (req, res) => {
    try {
        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query)
            .populate('owner', 'user employeeId')
            .populate('filters.segments', 'name contactCount')
            .populate('actions.config.userId', 'user')
            .populate('actions.config.assignedTo', 'user');

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        res.status(200).json({
            success: true,
            data: automation,
        });
    } catch (error) {
        console.error('Error fetching automation:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching automation',
                details: error.message,
            },
        });
    }
};

// @desc    Create new automation
// @route   POST /api/marketing/automations
// @access  Private (Admin/Super Admin only)
exports.createAutomation = async (req, res) => {
    try {
        if (!canManageAutomations(req.user)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to create automations',
                },
            });
        }

        const { assigneeIds } = await resolveOwnAssigneeIds(req.user);
        const companyId = await getTenantCompanyId(req.user);
        const automationData = {
            ...req.body,
            owner: req.body.owner || (assigneeIds.length ? assigneeIds[0] : null),
            company: companyId || null,
            createdBy: req.user._id,
        };

        const automation = await Automation.create(automationData);

        res.status(201).json({
            success: true,
            message: 'Automation created successfully',
            data: automation,
        });
    } catch (error) {
        console.error('Error creating automation:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error creating automation',
                details: error.message,
            },
        });
    }
};

// @desc    Update automation
// @route   PUT /api/marketing/automations/:id
// @access  Private (Admin/Super Admin only)
exports.updateAutomation = async (req, res) => {
    try {
        if (!canManageAutomations(req.user)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to update automations',
                },
            });
        }

        const updates = { ...req.body };
        delete updates.company;
        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOneAndUpdate(
            query,
            updates,
            { new: true, runValidators: true }
        );

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        res.status(200).json({
            success: true,
            message: 'Automation updated successfully',
            data: automation,
        });
    } catch (error) {
        console.error('Error updating automation:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error updating automation',
                details: error.message,
            },
        });
    }
};

// @desc    Delete automation
// @route   DELETE /api/marketing/automations/:id
// @access  Private (Super Admin only)
exports.deleteAutomation = async (req, res) => {
    try {
        const slug = resolveRoleSlug(req.user);
        if (slug !== 'super_admin' && slug !== 'admin') {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to delete automations',
                },
            });
        }

        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query);

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        await automation.deleteOne();

        res.status(200).json({
            success: true,
            message: 'Automation deleted successfully',
        });
    } catch (error) {
        console.error('Error deleting automation:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error deleting automation',
                details: error.message,
            },
        });
    }
};

// @desc    Toggle automation status (active/paused)
// @route   PATCH /api/marketing/automations/:id/status
// @access  Private (Admin/Super Admin only)
exports.toggleAutomationStatus = async (req, res) => {
    try {
        if (!canManageAutomations(req.user)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to modify automation status',
                },
            });
        }

        const { status } = req.body;

        if (!['active', 'paused', 'draft'].includes(status)) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'INVALID_STATUS',
                    message: 'Invalid status value',
                },
            });
        }

        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOneAndUpdate(
            query,
            { status },
            { new: true }
        );

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        res.status(200).json({
            success: true,
            message: `Automation ${status}`,
            data: automation,
        });
    } catch (error) {
        console.error('Error toggling automation status:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error toggling automation status',
                details: error.message,
            },
        });
    }
};

// @desc    Get automation execution history
// @route   GET /api/marketing/automations/:id/history
// @access  Private
exports.getAutomationHistory = async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;

        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query);

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        // Paginate execution history
        const skip = (page - 1) * limit;
        const history = automation.executionHistory
            .sort((a, b) => b.executedAt - a.executedAt)
            .slice(skip, skip + parseInt(limit));

        const totalItems = automation.executionHistory.length;

        res.status(200).json({
            success: true,
            data: {
                history,
                metrics: automation.metrics,
                pagination: {
                    currentPage: parseInt(page),
                    totalPages: Math.ceil(totalItems / limit),
                    totalItems,
                    itemsPerPage: parseInt(limit),
                },
            },
        });
    } catch (error) {
        console.error('Error fetching automation history:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching automation history',
                details: error.message,
            },
        });
    }
};

// @desc    Test automation
// @route   POST /api/marketing/automations/:id/test
// @access  Private (Admin/Super Admin only)
exports.testAutomation = async (req, res) => {
    try {
        if (!canManageAutomations(req.user)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to test automations',
                },
            });
        }

        const { entityType, entityId } = req.body || {};

        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query);

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        const result = await runAutomationExecution(automation, entityType, entityId, true);

        res.status(200).json({
            success: true,
            message: 'Automation test completed',
            data: result,
        });
    } catch (error) {
        console.error('Error testing automation:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error testing automation',
                details: error.message,
            },
        });
    }
};

// @desc    Trigger automation manually
// @route   POST /api/marketing/automations/:id/trigger
// @access  Private (Admin/Super Admin only)
exports.triggerAutomation = async (req, res) => {
    try {
        if (!canManageAutomations(req.user)) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'Not authorized to trigger automations',
                },
            });
        }

        const { entityType, entityId } = req.body || {};

        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query);

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        if (automation.status !== 'active') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'AUTOMATION_NOT_ACTIVE',
                    message: 'Automation must be active to trigger',
                },
            });
        }

        const result = await runAutomationExecution(automation, entityType, entityId, false);

        res.status(200).json({
            success: result.success,
            message: result.success ? 'Automation triggered successfully' : 'Automation execution failed',
            data: result,
        });
    } catch (error) {
        console.error('Error triggering automation:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error triggering automation',
                details: error.message,
            },
        });
    }
};

// @desc    Get automation statistics
// @route   GET /api/marketing/automations/:id/stats
// @access  Private
exports.getAutomationStats = async (req, res) => {
    try {
        const query = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const automation = await Automation.findOne(query);

        if (!automation) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Automation not found',
                },
            });
        }

        const metrics = automation.metrics || { totalExecutions: 0, successfulExecutions: 0, failedExecutions: 0 };
        const history = Array.isArray(automation.executionHistory) ? automation.executionHistory : [];
        const totalExec = Number(metrics.totalExecutions || 0);
        const stats = {
            metrics,
            successRate: totalExec > 0 ? (Number(metrics.successfulExecutions || 0) / totalExec) * 100 : 0,
            failureRate: totalExec > 0 ? (Number(metrics.failedExecutions || 0) / totalExec) * 100 : 0,
            averageActionsPerExecution: history.length > 0
                ? history.reduce((sum, h) => sum + Number(h.actionsExecuted || 0), 0) / history.length
                : 0,
            recentExecutions: history.slice(-10).reverse(),
        };

        res.status(200).json({
            success: true,
            data: stats,
        });
    } catch (error) {
        console.error('Error fetching automation stats:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching automation stats',
                details: error.message,
            },
        });
    }
};
