const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const Contact = require('../models/Contact');
const User = require('../models/User');
const Role = require('../models/Role');
const { createNotification } = require('../utils/notification');
const {
    applyTenantScope,
    getTenantCompanyId,
    isTeamManagerOrAdmin,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);

const buildTicketAccessQuery = async (baseQuery, user) => {
    let query = { ...(baseQuery || {}) };
    if (!isTeamManagerOrAdmin(user)) {
        const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
        const ownerCond = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { assignedTo: { $in: assigneeIds } };
        query = intersectQuery(query, ownerCond);
    }
    return applyTenantScope(query, user, 'default');
};

// @desc    Get all tickets with filtering and pagination
// @route   GET /api/tickets
// @access  Private
exports.getAllTickets = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status,
            priority,
            category,
            assignedTo,
            contact,
            sortBy = 'createdAt',
            sortOrder = 'desc',
        } = req.query;

        let query = {};

        // Search
        if (search) {
            const safeRx = escapeRegex(String(search).trim());
            query.$or = [
                { subject: { $regex: safeRx, $options: 'i' } },
                { ticketNumber: { $regex: safeRx, $options: 'i' } },
            ];
        }

        if (status) query.status = status;
        if (priority) query.priority = priority;
        if (category) query.category = category;
        if (assignedTo && mongoose.isValidObjectId(assignedTo) && isTeamManagerOrAdmin(req.user)) {
            query.assignedTo = assignedTo;
        }
        if (contact && mongoose.isValidObjectId(contact)) query.contact = contact;

        query = await buildTicketAccessQuery(query, req.user);

        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
        const skip = (parsedPage - 1) * parsedLimit;
        const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

        const tickets = await Ticket.find(query)
            .populate('contact', 'firstName lastName email company')
            .populate({ path: 'assignedTo', select: 'user employeeId designation', populate: { path: 'user', select: 'name' } })
            .sort(sort)
            .skip(skip)
            .limit(parsedLimit);

        const totalItems = await Ticket.countDocuments(query);

        res.status(200).json({
            success: true,
            data: {
                tickets,
                pagination: {
                    currentPage: parsedPage,
                    totalPages: Math.ceil(totalItems / parsedLimit),
                    totalItems,
                    itemsPerPage: parsedLimit,
                },
            },
        });
    } catch (error) {
        console.error('Error fetching tickets:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching tickets',
            },
        });
    }
};

// @desc    Get ticket by ID
// @route   GET /api/tickets/:id
// @access  Private
exports.getTicketById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid ticket id' } });
        }
        const ticket = await Ticket.findOne(await buildTicketAccessQuery({ _id: req.params.id }, req.user))
            .populate('contact', 'firstName lastName email phone company')
            .populate({ path: 'assignedTo', select: 'user employeeId', populate: { path: 'user', select: 'name email' } })
            .populate('messages.sentBy', 'name email role')
            .populate('createdBy', 'name');

        if (!ticket) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Ticket not found',
                },
            });
        }

        res.status(200).json({
            success: true,
            data: ticket,
        });
    } catch (error) {
        console.error('Error fetching ticket:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching ticket',
            },
        });
    }
};

// @desc    Create new ticket
// @route   POST /api/tickets
// @access  Private
exports.createTicket = async (req, res) => {
    try {
        const { contact, subject, description, priority, category, type } = req.body;

        console.log('📥 Received ticket creation request:', { contact, subject, description, priority, category, type });
        console.log('👤 User:', req.user?._id, req.user?.name);

        // Validate required fields
        if (!contact || !mongoose.isValidObjectId(contact)) {
            console.log('❌ Validation failed: Contact is required');
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Contact is required',
                    details: 'Please select a valid customer/contact for this ticket',
                },
            });
        }

        if (!subject || !description) {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Missing required fields',
                    details: 'Subject and description are required',
                },
            });
        }

        // Verify contact exists within tenant
        const contactExists = await Contact.findOne(await applyTenantScope({ _id: contact }, req.user, 'contact'));
        if (!contactExists) {
            console.log('❌ Contact not found:', contact);
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid contact',
                    details: 'The selected contact does not exist',
                },
            });
        }

        const companyId = await getTenantCompanyId(req.user);

        const ticketData = {
            company: companyId || null,
            contact,
            subject,
            description,
            priority,
            category,
            type,
            createdBy: req.user._id,
            status: 'new', // Default status
        };

        console.log('💾 Creating ticket with data:', ticketData);
        const ticket = await Ticket.create(ticketData);
        console.log('✅ Ticket created successfully:', ticket._id);
        if (companyId) {
            const { dispatchOutboundEvent } = require('../utils/outboundDispatcher');
            dispatchOutboundEvent(companyId, 'ticket.created', {
                ticketId: ticket._id,
                subject,
                priority: ticket.priority,
            }).catch(() => {});
        }

        // Notify company admins about new ticket (wrapped in try-catch to prevent blocking)
        try {
            const adminQuery = { role: { $in: ['admin', 'super_admin'] }, isActive: true };
            if (companyId) adminQuery.company = companyId;
            const admins = await User.find(adminQuery).select('_id').limit(20).lean();

            for (const admin of admins) {
                await createNotification(
                    admin._id,
                    'info',
                    'New Ticket Created',
                    `Ticket #${ticket._id} created by ${req.user.name}: ${subject}`,
                    `/support/tickets/${ticket._id}`
                );
            }
        } catch (notificationError) {
            console.error('⚠️ Failed to send notifications (non-critical):', notificationError.message);
        }

        res.status(201).json({
            success: true,
            message: 'Ticket created successfully',
            data: ticket,
        });
    } catch (error) {
        console.error('❌ Error creating ticket:', error);

        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Validation failed',
                    details: messages.join(', '),
                },
            });
        }

        if (error.name === 'CastError') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Invalid data format',
                    details: `Invalid ${error.path}: ${error.value}`,
                },
            });
        }

        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error creating ticket',
                details: error.message,
            },
        });
    }
};

// @desc    Update ticket
// @route   PUT /api/tickets/:id
// @access  Private
exports.updateTicket = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid ticket id' });
        }
        const updates = { ...(req.body || {}) };
        delete updates._id;
        delete updates.company;
        delete updates.createdBy;
        if (!isTeamManagerOrAdmin(req.user)) {
            delete updates.assignedTo;
        }

        if (updates.status === 'resolved' || updates.status === 'closed') {
            if (!updates.resolution) updates.resolution = {};
            updates.resolution.resolvedAt = new Date();
            updates.resolution.resolvedBy = req.user._id;
            updates.closedAt = new Date();
        }

        const ticket = await Ticket.findOneAndUpdate(
            await buildTicketAccessQuery({ _id: req.params.id }, req.user),
            updates,
            { new: true, runValidators: true }
        );

        if (!ticket) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Ticket not found',
                },
            });
        }

        res.status(200).json({
            success: true,
            message: 'Ticket updated successfully',
            data: ticket,
        });
    } catch (error) {
        console.error('Error updating ticket:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error updating ticket',
                details: error.message,
            },
        });
    }
};

// @desc    Add message to ticket thread
// @route   POST /api/tickets/:id/messages
// @access  Private
exports.addMessage = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid ticket id' });
        }
        const { content, isInternal, attachments } = req.body;
        if (!content?.trim()) {
            return res.status(400).json({ success: false, message: 'Reply content is required' });
        }

        const ticket = await Ticket.findOne(await buildTicketAccessQuery({ _id: req.params.id }, req.user));
        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found' });
        }

        ticket.sla ||= {};
        const newMessage = {
            messageType: isInternal ? 'internal' : 'agent',
            content: content.trim(),
            body: content.trim(),
            attachments,
            sentBy: req.user._id,
            isInternal: isInternal || false,
            sentAt: new Date()
        };

        ticket.messages.push(newMessage);

        if (!isInternal && !ticket.sla.firstResponseAt) {
            ticket.sla.firstResponseAt = new Date();
        }

        if (ticket.status === 'new') {
            ticket.status = 'open';
        }

        await ticket.save();
        await ticket.populate({ path: 'assignedTo', populate: { path: 'user', select: 'name email' } });

        const messageAuthorId = req.user._id.toString();

        if (ticket.createdBy && ticket.createdBy.toString() !== messageAuthorId) {
            await createNotification(
                ticket.createdBy,
                'info',
                'New Reply on Ticket',
                `New reply on ticket #${ticket.ticketNumber || ticket._id}: ${content.trim().substring(0, 50)}...`,
                `/support/tickets/${ticket._id}`
            );
        }

        if (ticket.assignedTo && ticket.assignedTo.user && String(ticket.assignedTo.user?._id || ticket.assignedTo.user) !== messageAuthorId) {
            await createNotification(
                ticket.assignedTo.user?._id || ticket.assignedTo.user,
                'info',
                'New Reply on Ticket',
                `New reply on ticket #${ticket.ticketNumber || ticket._id}: ${content.trim().substring(0, 50)}...`,
                `/support/tickets/${ticket._id}`
            );
        }

        res.status(201).json({
            success: true,
            data: ticket.messages[ticket.messages.length - 1]
        });

    } catch (error) {
        console.error('Error adding message:', error);
        res.status(500).json({ success: false, message: 'Error adding message' });
    }
};

// @desc    Delete ticket
// @route   DELETE /api/tickets/:id
// @access  Private (Admin only)
exports.deleteTicket = async (req, res) => {
    try {
        const slug = getRoleSlug(req.user);
        if (slug !== 'admin' && slug !== 'super_admin') {
            return res.status(403).json({
                success: false,
                error: { code: 'FORBIDDEN', message: 'Not authorized' },
            });
        }
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid ticket id' });
        }

        const ticket = await Ticket.findOneAndDelete(await applyTenantScope({ _id: req.params.id }, req.user, 'default'));

        if (!ticket) {
            return res.status(404).json({ success: false, message: 'Ticket not found' });
        }

        res.status(200).json({ success: true, message: 'Ticket deleted successfully' });
    } catch (error) {
        console.error('Error deleting ticket:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

// @desc    Get ticket metrics (SLA, Volume)
// @route   GET /api/tickets/metrics/overview
// @access  Private
exports.getTicketMetrics = async (req, res) => {
    try {
        const base = await buildTicketAccessQuery({}, req.user);
        const withBase = (extra) => (base.$and ? { ...base, $and: [...base.$and, extra] } : Object.keys(base).length ? { $and: [base, extra] } : extra);
        const [totalTickets, newTickets, inProgressTickets, openTickets, resolvedTickets, slaBreached] = await Promise.all([
            Ticket.countDocuments(base),
            Ticket.countDocuments(withBase({ status: { $in: ['new', 'open'] } })),
            Ticket.countDocuments(withBase({ status: 'in-progress' })),
            Ticket.countDocuments(withBase({ status: { $in: ['new', 'open', 'in-progress'] } })),
            Ticket.countDocuments(withBase({ status: { $in: ['resolved', 'closed'] } })),
            Ticket.countDocuments(withBase({
                $or: [{ 'sla.isFirstResponseBreached': true }, { 'sla.isResolutionBreached': true }]
            })),
        ]);

        res.status(200).json({
            success: true,
            data: {
                totalTickets,
                newTickets,
                inProgressTickets,
                openTickets,
                resolvedTickets,
                slaBreached,
                resolutionRate: totalTickets ? ((resolvedTickets / totalTickets) * 100).toFixed(1) : 0
            }
        });
    } catch (error) {
        console.error('Error fetching metrics:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
