const mongoose = require('mongoose');
const LifecycleEvent = require('../../models/LifecycleEvent');
const Employee = require('../../models/Employee');
const logActivity = require('../../utils/activityLogger');
const { applyTenantScope } = require('../../utils/tenantHelper');

const getRoleSlug = (user) => (typeof user?.role === 'object' ? user.role?.slug : user?.role);
const isHrAdmin = (user) => ['super_admin', 'admin', 'hrm_admin'].includes(getRoleSlug(user));

// @desc    Create lifecycle event
// @route   POST /api/hrm/lifecycle
// @access  Private (Admin)
exports.createLifecycleEvent = async (req, res) => {
  try {
    const {
      employeeId,
      eventType,
      eventDate,
      title,
      description,
      details,
    } = req.body;

    if (!mongoose.isValidObjectId(employeeId)) {
      return res.status(400).json({ success: false, message: 'Invalid employee id' });
    }
    const employee = await Employee.findOne(await applyTenantScope({ _id: employeeId, deletedAt: null }, req.user, 'employee'));
    if (!employee) {
      return res.status(404).json({
        success: false,
        message: 'Employee not found',
      });
    }

    const event = await LifecycleEvent.create({
      employee: employee._id,
      eventType,
      eventDate,
      title,
      description,
      details,
      initiatedBy: req.user._id,
    });

    // Update employee record based on event type
    if (eventType === 'promotion' && details?.newDesignation) {
      employee.designation = details.newDesignation;
      if (details.newDepartment) employee.department = details.newDepartment;
      if (details.reportingManager?.new) employee.manager = details.reportingManager.new;
    } else if (eventType === 'transfer' && details?.newDepartment) {
      employee.department = details.newDepartment;
      if (details.reportingManager?.new) employee.manager = details.reportingManager.new;
    } else if (eventType === 'role_change' && details?.newRole) {
      employee.designation = details.newRole;
      if (details.reportingManager?.new) employee.manager = details.reportingManager.new;
    } else if (eventType === 'department_change' && details?.newDepartment) {
      employee.department = details.newDepartment;
      if (details.reportingManager?.new) employee.manager = details.reportingManager.new;
    } else if (eventType === 'probation_complete') {
      employee.probationStatus = 'completed';
    }

    await employee.save();

    await logActivity(req.user._id, 'created_lifecycle_event', `Created ${eventType} event for ${employee.employeeId}`);

    res.status(201).json({
      success: true,
      data: event,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get lifecycle events
// @route   GET /api/hrm/lifecycle
// @access  Private
exports.getLifecycleEvents = async (req, res) => {
  try {
    const { employeeId, eventType } = req.query;
    let query = {};

    if (employeeId && isHrAdmin(req.user)) {
      query.employee = employeeId;
    } else if (!isHrAdmin(req.user)) {
      const employee = await Employee.findOne({ user: req.user._id, deletedAt: null });
      query.employee = employee ? employee._id : new mongoose.Types.ObjectId();
    }

    if (eventType) query.eventType = eventType;
    query = await applyTenantScope(query, req.user, 'attendance');

    const events = await LifecycleEvent.find(query)
      .populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name email' } })
      .populate('approvedBy', 'name email')
      .populate('initiatedBy', 'name email')
      .sort({ eventDate: -1 })
      .lean();

    res.status(200).json({
      success: true,
      count: events.length,
      data: events,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get lifecycle timeline for employee
// @route   GET /api/hrm/lifecycle/employee/:employeeId/timeline
// @access  Private
exports.getEmployeeTimeline = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.employeeId)) {
      return res.status(400).json({ success: false, message: 'Invalid employee id' });
    }
    const employee = await Employee.findOne(await applyTenantScope({ _id: req.params.employeeId, deletedAt: null }, req.user, 'employee'));
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    if (!isHrAdmin(req.user) && String(employee.user) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const events = await LifecycleEvent.find({ employee: employee._id })
      .populate('approvedBy', 'name email')
      .populate('initiatedBy', 'name email')
      .sort({ eventDate: 1 })
      .lean();

    const timeline = [{
      eventType: 'joining',
      eventDate: employee.joiningDate,
      title: 'Joined Organization',
      description: `Started as ${employee.designation} in ${employee.department}`,
      status: 'completed',
    }, ...events];

    res.status(200).json({
      success: true,
      count: timeline.length,
      data: timeline,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single lifecycle event
// @route   GET /api/hrm/lifecycle/:id
// @access  Private
exports.getLifecycleEvent = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lifecycle event id' });
    }
    const event = await LifecycleEvent.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'))
      .populate({ path: 'employee', select: 'employeeId user', populate: { path: 'user', select: 'name email' } })
      .populate('approvedBy', 'name email')
      .populate('initiatedBy', 'name email');

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Lifecycle event not found',
      });
    }

    res.status(200).json({
      success: true,
      data: event,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update lifecycle event
// @route   PUT /api/hrm/lifecycle/:id
// @access  Private (Admin)
exports.updateLifecycleEvent = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lifecycle event id' });
    }
    const filter = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
    const event = await LifecycleEvent.findOne(filter);

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Lifecycle event not found',
      });
    }

    const updates = { ...(req.body || {}) };
    delete updates._id;
    delete updates.employee;
    const updated = await LifecycleEvent.findOneAndUpdate(
      filter,
      updates,
      { new: true, runValidators: true }
    );

    await logActivity(req.user._id, 'updated_lifecycle_event', `Updated lifecycle event ${req.params.id}`);

    res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Approve lifecycle event
// @route   PUT /api/hrm/lifecycle/:id/approve
// @access  Private (Admin)
exports.approveLifecycleEvent = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid lifecycle event id' });
    }
    const event = await LifecycleEvent.findOne(await applyTenantScope({ _id: req.params.id }, req.user, 'attendance'));

    if (!event) {
      return res.status(404).json({
        success: false,
        message: 'Lifecycle event not found',
      });
    }

    event.status = 'approved';
    event.approvedBy = req.user._id;

    await event.save();

    await logActivity(req.user._id, 'approved_lifecycle_event', `Approved lifecycle event ${req.params.id}`);

    res.status(200).json({
      success: true,
      data: event,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

