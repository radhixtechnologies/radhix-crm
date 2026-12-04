const FollowUp = require('../../models/FollowUp');
const Lead = require('../../models/Lead');
const Employee = require('../../models/Employee');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const sendError = (res, error) => {
  if (error?.name === 'ValidationError') {
    const msg = Object.values(error.errors || {}).map((e) => e.message).join(', ') || error.message;
    return res.status(400).json({ success: false, message: msg });
  }
  if (error?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid follow-up ID' });
  }
  return res.status(error.statusCode || 500).json({ success: false, message: error.message });
};

// GET /api/institute/followups
exports.getFollowUps = async (req, res) => {
  try {
    const { status, search, page = 1, limit = 50 } = req.query;

    // Get all tenant-scoped institute inquiry IDs
    let inquiryQuery = { isInstituteInquiry: true, isDeleted: { $ne: true } };
    if (search) {
      inquiryQuery.$or = [
        { name: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
      ];
    }
    inquiryQuery = await applyTenantScope(inquiryQuery, req.user, 'lead');
    const instituteInquiries = await Lead.find(inquiryQuery).select('_id name phone email courseInterested preferredBatch status').lean();
    const inquiryMap = new Map(instituteInquiries.map(i => [String(i._id), i]));
    const inquiryIds = Array.from(inquiryMap.keys());

    const baseScope = await applyTenantScope({ type: 'lead', relatedId: { $in: inquiryIds } }, req.user);
    const followUpQuery = { ...baseScope };

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

    if (status === 'overdue') {
      followUpQuery.status = 'pending';
      followUpQuery.scheduledDate = { $lt: startOfToday };
    } else if (status === 'due_today') {
      followUpQuery.status = 'pending';
      followUpQuery.scheduledDate = { $gte: startOfToday, $lte: endOfToday };
    } else if (status === 'upcoming') {
      followUpQuery.status = 'pending';
      followUpQuery.scheduledDate = { $gt: endOfToday };
    } else if (status === 'completed') {
      followUpQuery.status = 'completed';
    } else if (status === 'pending') {
      followUpQuery.status = 'pending';
    }

    const currentPage = Math.max(1, Number(page) || 1);
    const pageLimit = Math.min(100, Math.max(1, Number(limit) || 50));

    const [allInstituteFollowUps, total] = await Promise.all([
      FollowUp.find(followUpQuery)
        .populate('assignedTo', 'user employeeId department')
        .populate('createdBy', 'name email')
        .sort({ scheduledDate: 1 })
        .skip((currentPage - 1) * pageLimit)
        .limit(pageLimit)
        .lean(),
      FollowUp.countDocuments(followUpQuery),
    ]);

    // Enhance follow-ups with inquiry info and overdue flag
    const data = allInstituteFollowUps.map(item => {
      const inquiry = inquiryMap.get(String(item.relatedId));
      const scheduled = new Date(item.scheduledDate);
      const isOverdue = item.status === 'pending' && scheduled < startOfToday;
      const isDueToday = item.status === 'pending' && scheduled >= startOfToday && scheduled <= endOfToday;

      return {
        ...item,
        inquiry: inquiry || null,
        isOverdue,
        isDueToday,
      };
    });

    // Summary counts for institute
    const allPending = await FollowUp.find({
      ...baseScope,
      status: 'pending',
    }).select('scheduledDate').lean();

    const overdueCount = allPending.filter(f => new Date(f.scheduledDate) < startOfToday).length;
    const dueTodayCount = allPending.filter(f => {
      const d = new Date(f.scheduledDate);
      return d >= startOfToday && d <= endOfToday;
    }).length;
    const upcomingCount = allPending.filter(f => new Date(f.scheduledDate) > endOfToday).length;
    const completedCount = await FollowUp.countDocuments({
      ...baseScope,
      status: 'completed',
    });

    res.json({
      success: true,
      data,
      total,
      page: currentPage,
      pages: Math.ceil(total / pageLimit),
      stats: {
        total: inquiryIds.length ? await FollowUp.countDocuments(baseScope) : 0,
        pending: allPending.length,
        dueToday: dueTodayCount,
        overdue: overdueCount,
        upcoming: upcomingCount,
        completed: completedCount,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// POST /api/institute/followups
exports.scheduleFollowUp = async (req, res) => {
  try {
    const { inquiryId, title, scheduledDate, scheduledTime, typeOfFollowUp, description, assignedTo } = req.body || {};

    if (!inquiryId) {
      return res.status(400).json({ success: false, message: 'Inquiry ID is required' });
    }
    if (!scheduledDate) {
      return res.status(400).json({ success: false, message: 'Scheduled date is required' });
    }
    const parsedDate = new Date(scheduledDate);
    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid scheduled date' });
    }

    const inquiryScope = await applyTenantScope({ _id: inquiryId, isDeleted: { $ne: true } }, req.user, 'lead');
    const inquiry = await Lead.findOne(inquiryScope);
    if (!inquiry) {
      return res.status(404).json({ success: false, message: 'Inquiry not found' });
    }

    // Determine assigned employee
    let assignee = assignedTo;
    if (!assignee) {
      const emp = await Employee.findOne({ user: req.user._id, deletedAt: null });
      assignee = emp?._id || inquiry.assignedTo || null;
    }

    const companyId = inquiry.tenantCompany || (await getTenantCompanyId(req.user)) || null;
    const followUp = await FollowUp.create({
      type: 'lead',
      relatedId: inquiry._id,
      title: title?.trim() || `Follow-up with ${inquiry.name}`,
      description: description ? description.trim() : '',
      scheduledDate: parsedDate,
      scheduledTime: scheduledTime || '',
      typeOfFollowUp: typeOfFollowUp || 'call',
      status: 'pending',
      assignedTo: assignee,
      company: companyId,
      createdBy: req.user._id,
    });

    // Update followUpDate on inquiry
    inquiry.followUpDate = parsedDate;
    inquiry.lastActivityDate = new Date();
    await inquiry.save();

    res.status(201).json({ success: true, data: followUp, message: 'Follow-up scheduled successfully' });
  } catch (error) {
    sendError(res, error);
  }
};

// PUT /api/institute/followups/:id
exports.updateFollowUp = async (req, res) => {
  try {
    const { status, scheduledDate, scheduledTime, outcome, description, typeOfFollowUp } = req.body || {};

    const scope = await applyTenantScope({ _id: req.params.id }, req.user);
    const followUp = await FollowUp.findOne(scope);
    if (!followUp) {
      return res.status(404).json({ success: false, message: 'Follow-up not found' });
    }

    if (status) {
      followUp.status = status;
      if (status === 'completed') {
        followUp.completedAt = new Date();
      } else if (status === 'pending') {
        followUp.completedAt = null;
      }
    }

    if (scheduledDate) {
      const parsedDate = new Date(scheduledDate);
      if (Number.isNaN(parsedDate.getTime())) {
        return res.status(400).json({ success: false, message: 'Invalid scheduled date' });
      }
      followUp.scheduledDate = parsedDate;
      // Also update inquiry followUpDate if still pending
      if (followUp.type === 'lead') {
        await Lead.findByIdAndUpdate(followUp.relatedId, { followUpDate: parsedDate });
      }
    }

    if (scheduledTime !== undefined) followUp.scheduledTime = scheduledTime;
    if (outcome !== undefined) followUp.outcome = outcome;
    if (description !== undefined) followUp.description = description;
    if (typeOfFollowUp) followUp.typeOfFollowUp = typeOfFollowUp;

    followUp.updatedAt = new Date();
    await followUp.save();

    res.json({ success: true, data: followUp, message: 'Follow-up updated successfully' });
  } catch (error) {
    sendError(res, error);
  }
};

// DELETE /api/institute/followups/:id
exports.deleteFollowUp = async (req, res) => {
  try {
    const scope = await applyTenantScope({ _id: req.params.id }, req.user);
    const followUp = await FollowUp.findOneAndDelete(scope);
    if (!followUp) {
      return res.status(404).json({ success: false, message: 'Follow-up not found' });
    }
    res.json({ success: true, message: 'Follow-up deleted successfully' });
  } catch (error) {
    sendError(res, error);
  }
};
