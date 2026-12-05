const mongoose = require('mongoose');
const Contact = require('../models/Contact');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Employee = require('../models/Employee');
const {
    applyTenantScope,
    getTenantCompanyId,
    isTeamManagerOrAdmin,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildContactAccessQuery = async (baseQuery, user) => {
    let query = { ...(baseQuery || {}) };
    if (!isTeamManagerOrAdmin(user)) {
        const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
        const ownerCond = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { assignedTo: { $in: assigneeIds } };
        query = intersectQuery(query, ownerCond);
    }
    return applyTenantScope(query, user, 'contact');
};

const canAccessContactOrLead = async (doc, user) => {
    if (isTeamManagerOrAdmin(user)) return true;
    const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
    const assignedId = String(doc?.assignedTo?._id || doc?.assignedTo || '');
    const creatorId = String(doc?.createdBy?._id || doc?.createdBy || '');
    const matchesAssignee = Boolean(assignedId && assigneeIds.some((id) => String(id) === assignedId));
    const matchesCreator = Boolean(creatorId && ownUserId && creatorId === String(ownUserId));
    return matchesAssignee || matchesCreator;
};

// @desc    Get all contacts
// @route   GET /api/contacts
// @access  Private
exports.getAllContacts = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 10,
            search = '',
            status,
            lifecycleStage,
            assignedTo,
            owner,
            client,
            sortBy = 'createdAt',
            sortOrder = 'desc',
        } = req.query;

        // Build query
        let query = {};

        // Search by name, email, phone, or company
        if (search && String(search).trim()) {
            const safeRx = escapeRegex(String(search).trim());
            query.$or = [
                { firstName: { $regex: safeRx, $options: 'i' } },
                { lastName: { $regex: safeRx, $options: 'i' } },
                { email: { $regex: safeRx, $options: 'i' } },
                { phone: { $regex: safeRx, $options: 'i' } },
                { company: { $regex: safeRx, $options: 'i' } },
            ];
        }

        // Filter by status
        if (status) {
            query.status = status;
        }

        // Filter by lifecycle stage
        if (lifecycleStage) {
            query.lifecycleStage = lifecycleStage;
        }

        // Filter by owner/assigned employee
        const ownerParam = assignedTo || owner;
        if (ownerParam === 'me') {
            const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(req.user);
            const meCond = ownUserId
                ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
                : { assignedTo: { $in: assigneeIds } };
            query = intersectQuery(query, meCond);
        } else if (ownerParam === 'unassigned') {
            query.assignedTo = null;
        } else if (ownerParam && mongoose.isValidObjectId(ownerParam) && isTeamManagerOrAdmin(req.user)) {
            query.assignedTo = ownerParam;
        }

        // Filter by client
        if (client) {
            query.client = client;
        }

        query = await buildContactAccessQuery(query, req.user);

        // Pagination
        const parsedPage = Math.max(1, parseInt(page, 10) || 1);
        const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 10));
        const skip = (parsedPage - 1) * parsedLimit;
        const sort = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

        // Execute query
        const contacts = await Contact.find(query)
            .populate({
                path: 'assignedTo',
                select: 'employeeId user',
                populate: {
                    path: 'user',
                    select: 'name email'
                }
            })
            .populate('campaign', 'name type')
            .sort(sort)
            .skip(skip)
            .limit(parsedLimit)
            .lean();

        // Get total count
        const totalItems = await Contact.countDocuments(query);

        res.status(200).json({
            success: true,
            data: {
                contacts,
                pagination: {
                    currentPage: parsedPage,
                    totalPages: Math.ceil(totalItems / parsedLimit),
                    totalItems,
                    itemsPerPage: parsedLimit,
                },
            },
        });
    } catch (error) {
        console.error('Error fetching contacts:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching contacts',
                details: error.message,
            },
        });
    }
};

// @desc    Get contact by ID
// @route   GET /api/contacts/:id
// @access  Private
exports.getContactById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'contact'))
            .populate({
                path: 'assignedTo',
                select: 'employeeId user department designation',
                populate: {
                    path: 'user',
                    select: 'name email'
                }
            })
            .populate('campaign', 'name type status')
            .populate('convertedFromLead')
            .populate('linkedDeals')
            .populate('linkedTickets')
            .populate('notes.addedBy', 'name email')
            .populate('communicationHistory.addedBy', 'name email')
            .populate('documents.uploadedBy', 'name email');

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        // Check permissions
        if (!(await canAccessContactOrLead(contact, req.user))) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'You do not have permission to view this contact',
                },
            });
        }

        res.status(200).json({
            success: true,
            data: contact,
        });
    } catch (error) {
        console.error('Error fetching contact:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching contact',
                details: error.message,
            },
        });
    }
};

// @desc    Create new contact
// @route   POST /api/contacts
// @access  Private
exports.createContact = async (req, res) => {
    try {
        const companyId = await getTenantCompanyId(req.user);
        const payload = { ...(req.body || {}) };
        delete payload._id;
        delete payload.tenantCompany;
        const isManager = isTeamManagerOrAdmin(req.user);
        const { ownEmpId } = await resolveOwnAssigneeIds(req.user);
        if (!isManager) {
            if (ownEmpId) payload.assignedTo = ownEmpId;
            else delete payload.assignedTo;
        } else if (!payload.assignedTo && ownEmpId) {
            payload.assignedTo = ownEmpId;
        }
        const contactData = {
            ...payload,
            company: payload.company || 'Individual',
            tenantCompany: companyId || null,
            createdBy: req.user._id,
        };

        const contact = await Contact.create(contactData);

        res.status(201).json({
            success: true,
            message: 'Contact created successfully',
            data: contact,
        });
    } catch (error) {
        console.error('Error creating contact:', error);

        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                error: {
                    code: 'DUPLICATE_ENTRY',
                    message: 'Contact with this email already exists',
                },
            });
        }

        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error creating contact',
                details: error.message,
            },
        });
    }
};

// @desc    Update contact
// @route   PUT /api/contacts/:id
// @access  Private
exports.updateContact = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await buildContactAccessQuery({ _id: req.params.id }, req.user));

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        // Check permissions
        if (!(await canAccessContactOrLead(contact, req.user))) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'You do not have permission to update this contact',
                },
            });
        }

        // Update contact
        const updates = { ...(req.body || {}) };
        delete updates._id;
        delete updates.tenantCompany;
        delete updates.createdBy;
        if (!isTeamManagerOrAdmin(req.user)) {
            delete updates.assignedTo;
        }
        Object.assign(contact, updates);
        await contact.save();

        res.status(200).json({
            success: true,
            message: 'Contact updated successfully',
            data: contact,
        });
    } catch (error) {
        console.error('Error updating contact:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error updating contact',
                details: error.message,
            },
        });
    }
};

// @desc    Delete contact
// @route   DELETE /api/contacts/:id
// @access  Private (Admin/SuperAdmin)
exports.deleteContact = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await buildContactAccessQuery({ _id: req.params.id }, req.user));

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        if (!(await canAccessContactOrLead(contact, req.user))) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'You do not have permission to delete this contact',
                },
            });
        }

        await contact.deleteOne();

        res.status(200).json({
            success: true,
            message: 'Contact deleted successfully',
        });
    } catch (error) {
        console.error('Error deleting contact:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error deleting contact',
                details: error.message,
            },
        });
    }
};

// @desc    Convert lead to contact
// @route   POST /api/contacts/convert-lead/:leadId
// @access  Private
exports.convertLeadToContact = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.leadId)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid lead id' } });
        }
        const lead = await Lead.findOne(await applyTenantScope({ _id: req.params.leadId, isDeleted: { $ne: true } }, req.user, 'lead'));

        if (!lead) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Lead not found',
                },
            });
        }

        if (!(await canAccessContactOrLead(lead, req.user))) {
            return res.status(403).json({
                success: false,
                error: {
                    code: 'FORBIDDEN',
                    message: 'You do not have permission to convert this lead',
                },
            });
        }

        if (lead.status === 'converted') {
            return res.status(400).json({
                success: false,
                error: {
                    code: 'VALIDATION_ERROR',
                    message: 'Lead has already been converted',
                },
            });
        }

        // Split name into first and last name
        const nameParts = String(lead.name || 'Contact').trim().split(' ');
        const firstName = nameParts[0] || 'Contact';
        const lastName = nameParts.slice(1).join(' ') || firstName;
        const tenantCompanyId = lead.tenantCompany || (await getTenantCompanyId(req.user)) || null;

        const isManager = isTeamManagerOrAdmin(req.user);
        const { ownEmpId } = await resolveOwnAssigneeIds(req.user);
        const contactAssignedTo = isManager
            ? (req.body?.assignedTo || lead.assignedTo || ownEmpId)
            : (lead.assignedTo || ownEmpId);

        // Create contact from lead
        const contactData = {
            companyId: undefined,
            firstName,
            lastName,
            email: lead.email,
            phone: lead.phone,
            company: lead.company,
            assignedTo: contactAssignedTo,
            lifecycleStage: req.body?.lifecycleStage || 'sales-qualified',
            source: lead.source,
            campaign: lead.campaign,
            convertedFromLead: lead._id,
            conversionDate: new Date(),
            tags: lead.tags || [],
            createdBy: req.user._id,
        };
        delete contactData.companyId;

        const contact = await Contact.create(contactData);

        // Update lead status
        lead.status = 'converted';
        lead.convertedToContact = contact._id;
        lead.conversionDate = new Date();
        await lead.save();

        // Create deal if requested
        let deal = null;
        if (req.body?.createDeal && req.body?.dealDetails) {
            const dealDetails = { ...(req.body.dealDetails || {}) };
            delete dealDetails._id;
            delete dealDetails.tenantCompany;
            deal = await Deal.create({
                ...dealDetails,
                tenantCompany: tenantCompanyId,
                contact: contact._id,
                assignedTo: req.user._id,
                createdBy: req.user._id,
            });

            // Link deal to contact
            contact.linkedDeals.push(deal._id);
            contact.totalDeals += 1;
            await contact.save();
        }

        res.status(201).json({
            success: true,
            message: 'Lead converted to contact successfully',
            data: {
                contact,
                deal,
            },
        });
    } catch (error) {
        console.error('Error converting lead:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error converting lead to contact',
                details: error.message,
            },
        });
    }
};

// @desc    Add communication to contact
// @route   POST /api/contacts/:id/communication
// @access  Private
exports.addCommunication = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await buildContactAccessQuery({ _id: req.params.id }, req.user));

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        const communication = {
            ...(req.body || {}),
            addedBy: req.user._id,
            createdAt: new Date(),
        };

        contact.communicationHistory.push(communication);
        contact.lastContactedDate = new Date();
        await contact.save();

        res.status(200).json({
            success: true,
            message: 'Communication added successfully',
            data: contact,
        });
    } catch (error) {
        console.error('Error adding communication:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error adding communication',
                details: error.message,
            },
        });
    }
};

// @desc    Add note to contact
// @route   POST /api/contacts/:id/notes
// @access  Private
exports.addNote = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await buildContactAccessQuery({ _id: req.params.id }, req.user));

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        const note = {
            content: req.body?.content,
            isPinned: req.body?.isPinned || false,
            addedBy: req.user._id,
            addedAt: new Date(),
        };

        contact.notes.push(note);
        await contact.save();

        res.status(200).json({
            success: true,
            message: 'Note added successfully',
            data: contact,
        });
    } catch (error) {
        console.error('Error adding note:', error);
        res.status(400).json({
            success: false,
            error: {
                code: 'VALIDATION_ERROR',
                message: 'Error adding note',
                details: error.message,
            },
        });
    }
};

// @desc    Get contact timeline (all activities)
// @route   GET /api/contacts/:id/timeline
// @access  Private
exports.getContactTimeline = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, error: { code: 'INVALID_ID', message: 'Invalid contact id' } });
        }
        const contact = await Contact.findOne(await buildContactAccessQuery({ _id: req.params.id }, req.user))
            .populate('communicationHistory.addedBy', 'name')
            .populate('notes.addedBy', 'name')
            .populate('linkedDeals')
            .populate('linkedTickets');

        if (!contact) {
            return res.status(404).json({
                success: false,
                error: {
                    code: 'NOT_FOUND',
                    message: 'Contact not found',
                },
            });
        }

        // Combine all timeline events
        const timeline = [
            ...(contact.communicationHistory || []).map(comm => ({
                type: 'communication',
                subType: comm.type,
                date: comm.date || comm.createdAt,
                data: comm,
            })),
            ...(contact.notes || []).map(note => ({
                type: 'note',
                date: note.addedAt,
                data: note,
            })),
            ...(contact.linkedDeals || []).map(deal => ({
                type: 'deal',
                date: deal.createdAt,
                data: deal,
            })),
            ...(contact.linkedTickets || []).map(ticket => ({
                type: 'ticket',
                date: ticket.createdAt,
                data: ticket,
            })),
        ];

        // Sort by date (most recent first)
        timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

        res.status(200).json({
            success: true,
            data: timeline,
        });
    } catch (error) {
        console.error('Error fetching timeline:', error);
        res.status(500).json({
            success: false,
            error: {
                code: 'SERVER_ERROR',
                message: 'Error fetching contact timeline',
                details: error.message,
            },
        });
    }
};
