const mongoose = require('mongoose');
const Activity = require('../models/Activity');
const User = require('../models/User');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const {
    applyTenantScope,
    getTenantCompanyId,
    isTeamManagerOrAdmin,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildActivityAccessQuery = async (baseQuery, user) => {
    let query = { ...(baseQuery || {}) };
    if (!isTeamManagerOrAdmin(user)) {
        const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
        const conds = [
            ...(assigneeIds.length ? [{ assignedTo: { $in: assigneeIds } }, { participants: { $in: assigneeIds } }] : []),
            ...(ownUserId ? [{ createdBy: ownUserId }] : []),
        ];
        query = intersectQuery(query, conds.length > 0 ? { $or: conds } : { _id: null });
    }
    return applyTenantScope(query, user, 'default');
};

// @desc    Get all activities with filtering
// @route   GET /api/activities
// @access  Private
exports.getActivities = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            type,
            status,
            assignedTo,
            search,
            relatedToEntity,
            relatedToId,
            sortBy = 'scheduledAt',
            sortOrder = 'desc',
        } = req.query;

        let query = {};

        const isManager = isTeamManagerOrAdmin(req.user);
        if (type) query.type = type;
        if (status) query.status = status;
        if (search && String(search).trim()) {
            const safeRx = escapeRegex(String(search).trim());
            query.$or = [
                { subject: { $regex: safeRx, $options: 'i' } },
                { description: { $regex: safeRx, $options: 'i' } },
            ];
        }
        if (assignedTo && mongoose.isValidObjectId(assignedTo) && isManager) query.assignedTo = assignedTo;

        // Filter by Related Entity (e.g. Lead, Contact)
        if (relatedToEntity && relatedToId && mongoose.isValidObjectId(relatedToId)) {
            query['relatedTo.entityType'] = relatedToEntity;
            query['relatedTo.entityId'] = relatedToId;
        }

        // Role-based access
        const roleSlug = typeof req.user.role === 'object' ? req.user.role?.slug : req.user.role;
        const Employee = require('../models/Employee');

        if (!isManager) {
            query = await buildActivityAccessQuery(query, req.user);
        } else if (roleSlug === 'super_admin') {
            query = await applyTenantScope(query, req.user, 'default');
        } else {
            const employee = await Employee.findOne({ user: req.user._id, deletedAt: null });
            const dept = employee ? employee.department : req.user.department;

            if (dept && roleSlug !== 'admin') {
                const empFilter = await applyTenantScope({ department: dept, deletedAt: null }, req.user, 'employee');
                const deptEmployees = await Employee.find(empFilter).select('_id');
                const deptEmpIds = deptEmployees.map(e => e._id);

                query = intersectQuery(query, {
                    $or: [
                        { assignedTo: { $in: deptEmpIds } },
                        { participants: { $in: deptEmpIds } },
                        { createdBy: req.user._id }
                    ]
                });
            }
            query = await applyTenantScope(query, req.user, 'default');
        }

        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 20));
        const skip = (parsedPage - 1) * parsedLimit;

        const activities = await Activity.find(query)
            .populate({ path: 'assignedTo', select: 'user employeeId designation', populate: { path: 'user', select: 'name email' } })
            .populate('participants', 'user employeeId')
            .populate('createdBy', 'name')
            .sort({ createdAt: -1, scheduledAt: -1 })
            .skip(skip)
            .limit(parsedLimit);

        const totalItems = await Activity.countDocuments(query);

        res.status(200).json({
            success: true,
            data: {
                activities,
                pagination: {
                    currentPage: parsedPage,
                    totalPages: Math.ceil(totalItems / parsedLimit),
                    totalItems,
                    itemsPerPage: parsedLimit,
                },
            },
        });
    } catch (error) {
        console.error('Error fetching activities:', error);
        res.status(500).json({ success: false, message: 'Error fetching activities' });
    }
};

// @desc    Create new activity
// @route   POST /api/activities
// @access  Private
exports.createActivity = async (req, res) => {
    try {
        const employee = await ensureEmployeeForUser(req.user);

        const companyId = await getTenantCompanyId(req.user);
        const payload = { ...(req.body || {}) };
        delete payload._id;
        delete payload.company;
        if (!payload.relatedTo?.entityType || !payload.relatedTo?.entityId) {
            delete payload.relatedTo;
        }

        const isManager = isTeamManagerOrAdmin(req.user);
        const defaultAssignee = employee ? employee._id : null;
        const activityData = {
            ...payload,
            company: companyId || null,
            createdBy: req.user._id,
            assignedTo: isManager ? (payload.assignedTo || defaultAssignee) : defaultAssignee,
        };

        const activity = await Activity.create(activityData);

        const populatedActivity = await Activity.findById(activity._id)
            .populate({ path: 'assignedTo', select: 'user employeeId', populate: { path: 'user', select: 'name' } });

        res.status(201).json({
            success: true,
            message: 'Activity created successfully',
            data: populatedActivity,
        });
    } catch (error) {
        console.error('Error creating activity:', error);
        res.status(400).json({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: error.message },
        });
    }
};

// @desc    Update activity
// @route   PUT /api/activities/:id
// @access  Private
exports.updateActivity = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid activity id' });
        }
        const updates = { ...(req.body || {}) };
        delete updates._id;
        delete updates.company;
        delete updates.createdBy;
        if (!isTeamManagerOrAdmin(req.user)) {
            delete updates.assignedTo;
        }

        if (updates.status === 'completed' && !updates.completedAt) {
            updates.completedAt = new Date();
        }

        const activity = await Activity.findOneAndUpdate(
            await buildActivityAccessQuery({ _id: req.params.id }, req.user),
            updates,
            { new: true, runValidators: true }
        );

        if (!activity) {
            return res.status(404).json({ success: false, message: 'Activity not found' });
        }

        res.status(200).json({
            success: true,
            message: 'Activity updated successfully',
            data: activity,
        });
    } catch (error) {
        console.error('Error updating activity:', error);
        res.status(400).json({ success: false, message: error.message });
    }
};

// @desc    Delete activity
// @route   DELETE /api/activities/:id
// @access  Private
exports.deleteActivity = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid activity id' });
        }
        const activity = await Activity.findOneAndDelete(
            await buildActivityAccessQuery({ _id: req.params.id }, req.user)
        );

        if (!activity) {
            return res.status(404).json({ success: false, message: 'Activity not found' });
        }

        res.status(200).json({ success: true, message: 'Activity deleted successfully' });
    } catch (error) {
        console.error('Error deleting activity:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Get upcoming activities for dashboard/reminders
// @route   GET /api/activities/upcoming
// @access  Private
exports.getUpcomingActivities = async (req, res) => {
    try {
        const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 5));

        const isManager = isTeamManagerOrAdmin(req.user);
        const roleSlug = typeof req.user.role === 'object' ? req.user.role?.slug : req.user.role;
        const Employee = require('../models/Employee');
        let query = {
            status: { $in: ['scheduled', 'in-progress'] },
            scheduledAt: { $gte: new Date() }
        };

        if (!isManager) {
            query = await buildActivityAccessQuery(query, req.user);
        } else if (roleSlug === 'super_admin') {
            query = await applyTenantScope(query, req.user, 'default');
        } else {
            const employee = await Employee.findOne({ user: req.user._id, deletedAt: null });
            const dept = employee ? employee.department : req.user.department;

            if (dept && roleSlug !== 'admin') {
                const empFilter = await applyTenantScope({ department: dept, deletedAt: null }, req.user, 'employee');
                const deptEmployees = await Employee.find(empFilter).select('_id');
                const deptEmpIds = deptEmployees.map(e => e._id);

                query = intersectQuery(query, {
                    $or: [
                        { assignedTo: { $in: deptEmpIds } },
                        { participants: { $in: deptEmpIds } },
                        { createdBy: req.user._id }
                    ]
                });
            }
            query = await applyTenantScope(query, req.user, 'default');
        }

        const activities = await Activity.find(query)
            .sort({ scheduledAt: 1 })
            .limit(limit)
            .populate('relatedTo.entityId', 'firstName lastName company name title subject');

        res.status(200).json({
            success: true,
            data: activities
        });

    } catch (error) {
        console.error('Error fetching upcoming activities:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
