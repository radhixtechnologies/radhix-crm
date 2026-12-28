const mongoose = require('mongoose');
const Deal = require('../models/Deal');
const DealActivity = require('../models/DealActivity');
const {
    applyTenantScope,
    getTenantCompanyId,
    isSuperAdminUser,
    intersectQuery,
    resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

async function buildDealAccessQuery(baseFilter, user) {
    let query = { ...(baseFilter || {}) };
    if (!isSuperAdminUser(user)) {
        const { ownUserId, assigneeIds } = await resolveOwnAssigneeIds(user);
        const ownerCond = ownUserId
            ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
            : { assignedTo: { $in: assigneeIds } };
        query = intersectQuery(query, ownerCond);
    }
    return applyTenantScope(query, user, 'deal');
}

function canUserAccessDealDoc(deal, user, { ownUserId, assigneeIds }) {
    if (isSuperAdminUser(user)) return true;
    const assignedId = String(deal?.assignedTo?._id || deal?.assignedTo || '');
    const creatorId = String(deal?.createdBy?._id || deal?.createdBy || '');
    const matchesAssignee = Boolean(assignedId && assigneeIds.some((id) => String(id) === assignedId));
    const matchesCreator = Boolean(creatorId && ownUserId && creatorId === String(ownUserId));
    return matchesAssignee || matchesCreator;
}

async function assertDealAccess(deal, user) {
    if (isSuperAdminUser(user)) return true;
    const identity = await resolveOwnAssigneeIds(user);
    return canUserAccessDealDoc(deal, user, identity);
}

// Get all deals with filters
exports.getDeals = async (req, res) => {
    try {
        const { stage, status, assignedTo, source, search, minValue, maxValue, page = 1, limit = 100 } = req.query;

        // Build filter query
        let filter = { isDeleted: false };
        const isManager = isSuperAdminUser(req.user);

        if (stage) filter.stage = stage;
        if (status) filter.status = status;
        if (source) filter.source = source;
        if (assignedTo && isManager) filter.assignedTo = assignedTo;
        if (minValue || maxValue) {
            filter.value = {};
            if (minValue) filter.value.$gte = Number(minValue);
            if (maxValue) filter.value.$lte = Number(maxValue);
        }

        // Search by title or client name
        if (search) {
            const safeSearch = String(search).trim().slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            if (safeSearch) {
                filter.$or = [
                    { title: { $regex: safeSearch, $options: 'i' } },
                    { name: { $regex: safeSearch, $options: 'i' } }
                ];
            }
        }

        filter = await buildDealAccessQuery(filter, req.user);

        const deals = await Deal.find(filter)
            .populate('client', 'name email')
            .populate('contact', 'name email')
            .populate('assignedTo', 'name email')
            .populate('createdBy', 'name')
            .sort({ createdAt: -1 })
            .limit(Number(limit))
            .skip((Number(page) - 1) * Number(limit));

        const total = await Deal.countDocuments(filter);

        res.json({
            success: true,
            data: deals,
            total,
            pages: Math.ceil(total / limit),
            currentPage: Number(page)
        });
    } catch (error) {
        console.error('Error fetching deals:', error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

// Get single deal by ID
exports.getDealById = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid deal id' });
        }
        const scopedQuery = await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal');
        const deal = await Deal.findOne(scopedQuery)
            .populate('client', 'name email phone company')
            .populate('contact', 'name email phone')
            .populate('assignedTo', 'name email')
            .populate('createdBy', 'name');

        if (!deal || deal.isDeleted) {
            return res.status(404).json({ success: false, message: 'Deal not found' });
        }

        if (!(await assertDealAccess(deal, req.user))) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        res.json({ success: true, data: deal });
    } catch (error) {
        console.error('Error fetching deal:', error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

// Create new deal
exports.createDeal = async (req, res) => {
    try {
        const companyId = await getTenantCompanyId(req.user);
        const isManager = isSuperAdminUser(req.user);
        const { sanitizeCustomFields } = require('../utils/customFieldSanitizer');
        const body = { ...(req.body || {}) };
        delete body._id;
        delete body.tenantCompany;
        delete body.createdBy;
        delete body.isDeleted;
        if (body.customFields !== undefined) {
            body.customFields = sanitizeCustomFields(body.customFields);
        }
        const dealData = {
            ...body,
            tenantCompany: companyId || null,
            createdBy: req.user._id,
            assignedTo: isManager ? (body.assignedTo || req.user._id) : req.user._id
        };

        const deal = await Deal.create(dealData);

        // Log activity
        await DealActivity.create({
            deal: deal._id,
            type: 'created',
            description: `Deal created by ${req.user.name}`,
            createdBy: req.user._id
        });

        const populatedDeal = await Deal.findById(deal._id)
            .populate('client', 'name email')
            .populate('assignedTo', 'name email');

        res.status(201).json({ success: true, data: populatedDeal });
    } catch (error) {
        console.error('Error creating deal:', error);
        res.status(400).json({ success: false, message: 'Failed to create deal', error: error.message });
    }
};

// Update deal
exports.updateDeal = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid deal id' });
        }
        const deal = await Deal.findOne(await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal'));

        if (!deal) {
            return res.status(404).json({ success: false, message: 'Deal not found' });
        }

        if (!(await assertDealAccess(deal, req.user))) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        const { sanitizeCustomFields } = require('../utils/customFieldSanitizer');
        const safeUpdates = { ...(req.body || {}) };
        delete safeUpdates.tenantCompany;
        delete safeUpdates.createdBy;
        delete safeUpdates.isDeleted;
        delete safeUpdates._id;
        if (Object.prototype.hasOwnProperty.call(safeUpdates, 'customFields')) {
            safeUpdates.customFields = sanitizeCustomFields(safeUpdates.customFields);
        }
        if (!isSuperAdminUser(req.user)) {
            delete safeUpdates.assignedTo;
        }

        const updatedDeal = await Deal.findOneAndUpdate(
            await buildDealAccessQuery({ _id: req.params.id, isDeleted: { $ne: true } }, req.user),
            safeUpdates,
            { new: true, runValidators: true }
        ).populate('client', 'name email')
            .populate('assignedTo', 'name email');

        // Log activity
        await DealActivity.create({
            deal: deal._id,
            type: 'updated',
            description: `Deal updated by ${req.user.name}`,
            createdBy: req.user._id
        });

        res.json({ success: true, data: updatedDeal });
    } catch (error) {
        console.error('Error updating deal:', error);
        res.status(400).json({ success: false, message: 'Failed to update deal', error: error.message });
    }
};

// Delete deal (soft delete)
exports.deleteDeal = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid deal id' });
        }
        const deal = await Deal.findOne(await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal'));

        if (!deal) {
            return res.status(404).json({ success: false, message: 'Deal not found' });
        }

        const identity = await resolveOwnAssigneeIds(req.user);
        if (!canUserAccessDealDoc(deal, req.user, identity)) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        // Only admin/manager can delete
        if (!isSuperAdminUser(req.user)) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        deal.isDeleted = true;
        await deal.save();

        res.json({ success: true, message: 'Deal deleted successfully' });
    } catch (error) {
        console.error('Error deleting deal:', error);
        res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
};

// Change deal stage (activity-driven validation)
exports.changeDealStage = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid deal id' });
        }
        const { stage, lostReason, lostNotes } = req.body || {};
        const deal = await Deal.findOne(await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal'));

        if (!deal) {
            return res.status(404).json({ success: false, message: 'Deal not found' });
        }

        if (!(await assertDealAccess(deal, req.user))) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        const oldStage = deal.stage;
        const Activity = require('../models/Activity');

        // ═══════════════════════════════════════════════════════
        // ACTIVITY-DRIVEN VALIDATION
        // ═══════════════════════════════════════════════════════

        // Get all activities for this deal
        const dealActivities = await Activity.find({
            'relatedTo.entityType': 'Deal',
            'relatedTo.entityId': deal._id
        });

        const normalizedStageMap = {
            'new-lead': 'new-deal',
            'contacted': 'new-deal',
            'qualified': 'new-deal',
            'proposal-sent': 'proposal',
            'won': 'closed-won',
            'lost': 'closed-lost',
        };
        const targetStage = normalizedStageMap[stage] || stage;
        const completedActivities = dealActivities.filter(a => a.status === 'completed');
        const upcomingActivities = dealActivities.filter(a =>
            a.status !== 'completed' && new Date(a.scheduledAt || a.dueDate) > new Date()
        );

        // RULE 1: Moving forward requires at least one upcoming activity
        const stageOrder = ['new-deal', 'proposal', 'quotation', 'negotiation', 'closed-won', 'closed-lost'];
        const oldIndex = stageOrder.indexOf(oldStage);
        const newIndex = stageOrder.indexOf(targetStage);
        const isMovingForward = newIndex > oldIndex;

        if (isMovingForward && upcomingActivities.length === 0 && targetStage !== 'closed-won' && targetStage !== 'closed-lost') {
            return res.status(400).json({
                success: false,
                message: '⚠️ Please schedule a follow-up activity before moving the deal forward.',
                requiresActivity: true
            });
        }

        // RULE 2: Stage-specific validations
        switch (targetStage) {
            case 'proposal':
                // Requires at least one completed activity (discussion happened)
                if (completedActivities.length === 0) {
                    return res.status(400).json({
                        success: false,
                        message: '❌ Cannot move to "Proposal" without completing at least one activity (call/meeting for requirement discussion).',
                        hint: 'Complete a Call or Meeting activity first'
                    });
                }
                break;

            case 'negotiation':
                // Requires proposal/quotation to have been reached
                if (!['proposal', 'quotation', 'negotiation'].includes(oldStage)) {
                    return res.status(400).json({
                        success: false,
                        message: '❌ Cannot move to "Negotiation" without sending a proposal first.',
                        hint: 'Move to "Proposal" stage first'
                    });
                }
                break;

            case 'closed-won': {
                // Requires at least one completed Meeting or Call
                const completedMeetingsOrCalls = completedActivities.filter(a =>
                    a.type === 'meeting' || a.type === 'call'
                );

                if (completedMeetingsOrCalls.length === 0) {
                    return res.status(400).json({
                        success: false,
                        message: '❌ Cannot mark deal as WON without at least one completed Meeting or Call.',
                        hint: 'Complete a Meeting or Call activity to confirm client agreement'
                    });
                }

                // Auto-set closure fields
                deal.probability = 100;
                deal.status = 'won';
                deal.wonDate = new Date();
                deal.closedDate = new Date();
                break;
            }

            case 'closed-lost':
                // Requires loss reason
                if (!lostReason) {
                    return res.status(400).json({
                        success: false,
                        message: '❌ Loss reason is required to mark deal as LOST.',
                        requiresLossReason: true
                    });
                }

                // Set loss fields
                deal.lostReason = lostReason;
                deal.lostNotes = lostNotes || '';
                deal.probability = 0;
                deal.status = 'lost';
                deal.lostDate = new Date();
                deal.closedDate = new Date();
                break;
        }

        // Update stage
        deal.stage = targetStage;

        // Update probability based on stage (if not won/lost)
        if (targetStage !== 'closed-won' && targetStage !== 'closed-lost') {
            const stageProbabilities = {
                'new-deal': 10,
                'proposal': 40,
                'quotation': 60,
                'negotiation': 80
            };
            deal.probability = stageProbabilities[targetStage] || deal.probability;
        }

        await deal.save();

        // Log activity
        const DealActivity = require('../models/DealActivity');
        await DealActivity.create({
            deal: deal._id,
            type: 'stage_change',
            description: `Stage changed from ${oldStage} to ${targetStage}`,
            oldValue: oldStage,
            newValue: targetStage,
            createdBy: req.user._id
        });

        res.json({
            success: true,
            data: deal,
            message: `Deal moved to ${targetStage} successfully`
        });
    } catch (error) {
        console.error('Error changing deal stage:', error);
        res.status(400).json({
            success: false,
            message: 'Failed to change stage',
            error: error.message
        });
    }
};

// Change deal status (won/lost)
exports.changeDealStatus = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(400).json({ success: false, message: 'Invalid deal id' });
        }
        const { status, lostReason, lostNotes } = req.body || {};
        const deal = await Deal.findOne(await applyTenantScope({ _id: req.params.id, isDeleted: { $ne: true } }, req.user, 'deal'));

        if (!deal) {
            return res.status(404).json({ success: false, message: 'Deal not found' });
        }

        if (!(await assertDealAccess(deal, req.user))) {
            return res.status(403).json({ success: false, message: 'Access denied' });
        }

        const oldStatus = deal.status;
        deal.status = status;

        if (status === 'won') {
            deal.wonDate = new Date();
            deal.stage = 'closed-won';
            deal.probability = 100;
        } else if (status === 'lost') {
            deal.lostDate = new Date();
            deal.lostReason = lostReason;
            deal.lostNotes = lostNotes;
            deal.stage = 'closed-lost';
            deal.probability = 0;
        }

        await deal.save();

        // Log activity
        await DealActivity.create({
            deal: deal._id,
            type: 'status_change',
            description: `Status changed from ${oldStatus} to ${status}`,
            oldValue: oldStatus,
            newValue: status,
            createdBy: req.user._id
        });

        res.json({ success: true, data: deal });
    } catch (error) {
        console.error('Error changing deal status:', error);
        res.status(400).json({ success: false, message: 'Failed to change status', error: error.message });
    }
};
