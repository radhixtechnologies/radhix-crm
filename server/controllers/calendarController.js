const mongoose = require('mongoose');
const CalendarEvent = require('../models/CalendarEvent');
const Leave = require('../models/Leave');
const Task = require('../models/Task');
const Activity = require('../models/Activity');
const Employee = require('../models/Employee');
const {
    applyTenantScope,
    getTenantCompanyId,
    isTeamManagerOrAdmin,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

// Helper to determine event color based on type
const getEventColor = (type, status) => {
    const colors = {
        meeting: '#8b5cf6',
        personal: '#3b82f6',
        holiday: '#10b981',
        interview: '#f59e0b',
        training: '#06b6d4',
        appraisal: '#ec4899',
        payroll: '#14b8a6',
        call: '#0ea5e9',
        email: '#a855f7',
        task: '#6366f1',
        note: '#94a3b8',
        sms: '#ec4899',
        demo: '#f43f5e',
        presentation: '#84cc16',
        reminder: '#eab308',
        leave_pending: '#f97316',
        leave_approved: '#ef4444',
        task_pending: '#6366f1',
        task_completed: '#9ca3af',
        cancelled: '#ef4444',
        completed: '#10b981',
    };

    if (status === 'cancelled') return colors.cancelled;
    if (type === 'leave') return status === 'Approved' ? colors.leave_approved : colors.leave_pending;
    if (type === 'task') return status === 'Completed' ? colors.task_completed : colors.task_pending;
    if (['call', 'email', 'meeting', 'demo', 'presentation', 'reminder'].includes(type) && status === 'completed') {
        return colors.completed;
    }

    return colors[type] || '#6b7280';
};

// @desc    Get all calendar events (Aggregated)
// @route   GET /api/calendar
// @access  Private
const getCalendarEvents = async (req, res) => {
    try {
        const { startDate, endDate } = req.query;
        const start = startDate ? new Date(startDate) : new Date(new Date().setFullYear(new Date().getFullYear() - 1));
        const end = endDate ? new Date(endDate) : new Date(new Date().setFullYear(new Date().getFullYear() + 1));

        const events = [];
        const isManager = isTeamManagerOrAdmin(req.user);
        const isEmployeeOnly = !isManager;
        const { ownUserId, ownEmpId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
        const safeEmpId = ownEmpId || new mongoose.Types.ObjectId();

        // 1. Fetch Custom Calendar Events
        let customEventQuery = {
            startDate: { $gte: start },
            endDate: { $lte: end },
        };

        if (isEmployeeOnly) {
            customEventQuery.$or = [
                { createdBy: req.user._id },
                { assignedTo: { $in: assigneeIds } },
                { roleVisibility: 'employee', isPrivate: false },
                { type: 'holiday' }
            ];
        } else if (typeof req.user?.role === 'object' ? req.user.role?.slug !== 'super_admin' : req.user?.role !== 'super_admin') {
            customEventQuery.$or = [
                { roleVisibility: { $in: ['admin', 'employee'] } },
                { createdBy: req.user._id }
            ];
        }

        customEventQuery = await applyTenantScope(customEventQuery, req.user, 'default');

        const customEvents = await CalendarEvent.find(customEventQuery)
            .populate('createdBy', 'name')
            .populate('assignedTo', 'name');

        customEvents.forEach(evt => {
            events.push({
                id: evt._id,
                title: evt.title,
                start: evt.startDate,
                end: evt.endDate,
                allDay: evt.allDay,
                type: evt.type,
                color: evt.color || getEventColor(evt.type),
                desc: evt.description,
                source: 'calendar',
                extendedProps: {
                    createdBy: evt.createdBy?.name,
                    assignedTo: evt.assignedTo?.name,
                    status: evt.status
                }
            });
        });

        // 2. Fetch Tasks
        let taskQuery = {
            dueDate: { $gte: start, $lte: end }
        };
        if (isEmployeeOnly) {
            taskQuery = intersectQuery(taskQuery, {
                $or: [
                    ...(assigneeIds.length ? [{ assignedTo: { $in: assigneeIds } }] : []),
                    ...(ownUserId ? [{ createdBy: ownUserId }] : []),
                ].length ? [
                    ...(assigneeIds.length ? [{ assignedTo: { $in: assigneeIds } }] : []),
                    ...(ownUserId ? [{ createdBy: ownUserId }] : []),
                ] : [{ _id: null }]
            });
        }
        taskQuery = await applyTenantScope(taskQuery, req.user, 'default');

        try {
            const tasks = await Task.find(taskQuery);
            tasks.forEach(task => {
                events.push({
                    id: `task-${task._id}`,
                    title: `Task: ${task.title}`,
                    start: task.dueDate,
                    end: task.dueDate,
                    allDay: true,
                    type: 'task',
                    color: getEventColor('task', task.status),
                    source: 'task',
                    extendedProps: {
                        status: task.status
                    }
                });
            });
        } catch (err) {
            console.log("Error fetching tasks for calendar:", err.message);
        }

        // 3. Fetch Leaves
        let leaveQuery = {
            startDate: { $gte: start },
            endDate: { $lte: end }
        };
        if (isEmployeeOnly) {
            leaveQuery.employee = safeEmpId;
        }
        leaveQuery = await applyTenantScope(leaveQuery, req.user, 'leave');

        try {
            const leaves = await Leave.find(leaveQuery).populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name' } });
            leaves.forEach(leave => {
                const empName = leave.employee?.user?.name || leave.employee?.name || leave.employee?.employeeId || 'Unknown';
                events.push({
                    id: `leave-${leave._id}`,
                    title: `Leave: ${empName} (${leave.reason})`,
                    start: leave.startDate,
                    end: leave.endDate,
                    allDay: true,
                    type: 'leave',
                    color: getEventColor('leave', leave.status),
                    source: 'leave',
                    extendedProps: {
                        status: leave.status
                    }
                });
            });
        } catch (err) {
            console.log("Error fetching leaves for calendar:", err.message);
        }

        // 4. Fetch Activities
        let activityQuery = {
            scheduledAt: { $gte: start, $lte: end }
        };
        if (isEmployeeOnly) {
            activityQuery = intersectQuery(activityQuery, {
                $or: [
                    ...(assigneeIds.length ? [{ assignedTo: { $in: assigneeIds } }, { participants: { $in: assigneeIds } }] : []),
                    ...(ownUserId ? [{ createdBy: ownUserId }] : []),
                ]
            });
        }
        activityQuery = await applyTenantScope(activityQuery, req.user, 'default');

        try {
            const activities = await Activity.find(activityQuery)
                .populate('relatedTo.entityId', 'firstName lastName name title subject company');

            activities.forEach(act => {
                let relatedName = '';
                if (act.relatedTo && act.relatedTo.entityId) {
                    const r = act.relatedTo.entityId;
                    relatedName = ` w/ ${r.firstName ? r.firstName + ' ' + r.lastName : r.name || r.title || r.subject || r.company || ''}`;
                }

                events.push({
                    id: `activity-${act._id}`,
                    title: `${act.type.charAt(0).toUpperCase() + act.type.slice(1)}${relatedName}`,
                    start: act.scheduledAt,
                    end: act.endTime || new Date(new Date(act.scheduledAt).getTime() + (act.duration || 60) * 60000),
                    allDay: act.allDay || false,
                    type: act.type,
                    color: getEventColor(act.type, act.status),
                    source: 'activity',
                    extendedProps: {
                        status: act.status,
                        description: act.description,
                        relatedTo: relatedName.replace(' w/ ', '')
                    }
                });
            });

        } catch (err) {
            console.log("Error fetching activities for calendar:", err.message);
        }

        res.json(events);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error fetching calendar events' });
    }
};

// @desc    Create a new event
// @route   POST /api/calendar
// @access  Private
const createEvent = async (req, res) => {
    try {
        const { title, description, type, startDate, endDate, allDay, assignedTo, roleVisibility, color } = req.body;
        const companyId = await getTenantCompanyId(req.user);

        const event = new CalendarEvent({
            company: companyId || null,
            title,
            description,
            type,
            startDate,
            endDate,
            allDay,
            createdBy: req.user._id,
            assignedTo,
            roleVisibility,
            color,
            status: 'confirmed'
        });

        const createdEvent = await event.save();
        res.status(201).json(createdEvent);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error creating event' });
    }
};

// @desc    Update an event
// @route   PUT /api/calendar/:id
// @access  Private
const updateEvent = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Invalid event id' });
        }
        const scopeFilter = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
        const event = await CalendarEvent.findOne(scopeFilter);

        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }

        const isAdmin = isTeamManagerOrAdmin(req.user);

        if (event.createdBy.toString() !== req.user._id.toString() && !isAdmin) {
            return res.status(403).json({ message: 'Not authorized to update this event' });
        }

        const updates = { ...(req.body || {}) };
        delete updates._id;
        delete updates.company;
        delete updates.createdBy;
        const updatedEvent = await CalendarEvent.findOneAndUpdate(scopeFilter, updates, { new: true });
        res.json(updatedEvent);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server Error updating event' });
    }
};

// @desc    Delete an event
// @route   DELETE /api/calendar/:id
// @access  Private
const deleteEvent = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ message: 'Invalid event id' });
        }
        const event = await CalendarEvent.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

        if (!event) {
            return res.status(404).json({ message: 'Event not found' });
        }

        const isAdmin = isTeamManagerOrAdmin(req.user);

        if (event.createdBy.toString() !== req.user._id.toString() && !isAdmin) {
            return res.status(403).json({ message: 'Not authorized to delete this event' });
        }

        await event.deleteOne();
        res.json({ message: 'Event removed' });
    } catch (error) {
        console.error('Delete Event Error:', error);
        res.status(500).json({ message: 'Server Error deleting event' });
    }
};

module.exports = {
    getCalendarEvents,
    createEvent,
    updateEvent,
    deleteEvent
};
