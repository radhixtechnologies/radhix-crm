const mongoose = require('mongoose');
const AttendanceRegularization = require('../models/AttendanceRegularization');
const Attendance = require('../models/Attendance');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const { applyTenantScope, getTenantCompanyId, isTeamManagerOrAdmin } = require('../utils/tenantHelper');

exports.listRegularizations = async (req, res) => {
  try {
    const isMgr = isTeamManagerOrAdmin(req.user);
    const filter = {};
    if (req.query.status && ['pending', 'approved', 'rejected'].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    if (!isMgr) {
      const emp = await ensureEmployeeForUser(req.user);
      if (!emp) return res.json({ success: true, data: [] });
      filter.employee = emp._id;
    }
    const scoped = await applyTenantScope(filter, req.user, isMgr ? 'attendance' : 'default');
    const finalFilter = isMgr ? scoped : { employee: filter.employee, ...(filter.status ? { status: filter.status } : {}) };
    const rows = await AttendanceRegularization.find(finalFilter)
      .populate({ path: 'employee', select: 'employeeId department user', populate: { path: 'user', select: 'name email' } })
      .populate('reviewedBy', 'name email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    res.json({ success: true, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.createRegularization = async (req, res) => {
  try {
    const { date, attendanceId, requestedCheckIn, requestedCheckOut, reason } = req.body || {};
    if (!date || !reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'Date and reason are required.' });
    }
    const employee = await ensureEmployeeForUser(req.user);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee profile not found.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    const doc = await AttendanceRegularization.create({
      company: companyId || employee.company || null,
      employee: employee._id,
      attendance: attendanceId && mongoose.isValidObjectId(attendanceId) ? attendanceId : null,
      date: new Date(date),
      requestedCheckIn: requestedCheckIn ? new Date(requestedCheckIn) : null,
      requestedCheckOut: requestedCheckOut ? new Date(requestedCheckOut) : null,
      reason: String(reason).trim().slice(0, 500),
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Regularisation request submitted.', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.reviewRegularization = async (req, res) => {
  try {
    if (!isTeamManagerOrAdmin(req.user)) {
      return res.status(403).json({ success: false, message: 'Only managers or admins can review regularisations.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid request id' });
    }
    const { status, reviewNote = '' } = req.body || {};
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Status must be approved or rejected' });
    }
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'attendance');
    const doc = await AttendanceRegularization.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Regularisation request not found' });

    doc.status = status;
    doc.reviewedBy = req.user._id;
    doc.reviewedAt = new Date();
    doc.reviewNote = String(reviewNote || '').trim();
    await doc.save();

    if (status === 'approved' && (doc.requestedCheckIn || doc.requestedCheckOut)) {
      let att = doc.attendance ? await Attendance.findById(doc.attendance) : null;
      if (!att) {
        const dayStart = new Date(doc.date); dayStart.setHours(0, 0, 0, 0);
        const dayEnd = new Date(doc.date); dayEnd.setHours(23, 59, 59, 999);
        att = await Attendance.findOne({ employee: doc.employee, date: { $gte: dayStart, $lte: dayEnd } });
      }
      if (att) {
        if (doc.requestedCheckIn) att.checkIn = doc.requestedCheckIn;
        if (doc.requestedCheckOut) att.checkOut = doc.requestedCheckOut;
        if (att.checkIn && att.checkOut && new Date(att.checkOut) > new Date(att.checkIn)) {
          const hrs = (new Date(att.checkOut) - new Date(att.checkIn)) / 3600000;
          att.hoursWorked = Math.min(24, Math.round(hrs * 10) / 10);
        }
        att.status = 'present';
        att.notes = `${att.notes ? `${att.notes} | ` : ''}[Regularised & approved]`;
        await att.save();
      }
    }

    res.json({ success: true, message: `Request ${status}.`, data: doc });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
