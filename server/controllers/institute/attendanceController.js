const StudentAttendance = require('../../models/StudentAttendance');
const Batch = require('../../models/Batch');
const Student = require('../../models/Student');
const { applyTenantScope, getTenantCompanyId } = require('../../utils/tenantHelper');

const sendError = (res, error) => {
  if (error?.name === 'ValidationError') {
    const msg = Object.values(error.errors || {}).map((e) => e.message).join(', ') || error.message;
    return res.status(400).json({ success: false, message: msg });
  }
  if (error?.name === 'CastError') {
    return res.status(400).json({ success: false, message: 'Invalid attendance ID' });
  }
  return res.status(error.statusCode || 500).json({ success: false, message: error.message });
};

const normalizeDate = (dateStr) => {
  if (!dateStr) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
  }
  if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    const [y, m, day] = dateStr.trim().split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, day, 0, 0, 0, 0));
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
};

// GET /api/institute/attendance/roster/:batchId
exports.getBatchRoster = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { date } = req.query;

    const batchScope = await applyTenantScope({ _id: batchId }, req.user);
    const batch = await Batch.findOne(batchScope)
      .populate('course', 'name code duration')
      .lean();

    if (!batch) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }

    const targetDate = normalizeDate(date);
    if (!targetDate) {
      return res.status(400).json({ success: false, message: 'Invalid attendance date' });
    }

    // Get all enrolled students in this batch
    const students = await Student.find({
      enrolledBatch: batch._id,
      status: { $in: ['enrolled', 'active'] },
    })
      .select('studentId name phone email status')
      .sort({ name: 1 })
      .lean();

    // Check if attendance already marked for this date
    const existingAttendance = await StudentAttendance.findOne({
      batch: batch._id,
      date: targetDate,
    }).lean();

    const existingMap = new Map();
    if (existingAttendance && Array.isArray(existingAttendance.records)) {
      existingAttendance.records.forEach((r) => {
        existingMap.set(String(r.student), r);
      });
    }

    const roster = students.map((student) => {
      const record = existingMap.get(String(student._id));
      return {
        student,
        status: record ? record.status : 'present',
        remarks: record ? record.remarks : '',
      };
    });

    res.json({
      success: true,
      data: {
        batch,
        date: targetDate,
        isAlreadyMarked: !!existingAttendance,
        markedAt: existingAttendance?.updatedAt || null,
        roster,
      },
    });
  } catch (error) {
    sendError(res, error);
  }
};

// POST /api/institute/attendance
exports.saveBatchAttendance = async (req, res) => {
  try {
    const { batchId, date, records } = req.body || {};

    if (!batchId) {
      return res.status(400).json({ success: false, message: 'Batch ID is required' });
    }
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ success: false, message: 'Attendance records are required' });
    }

    const batchScope = await applyTenantScope({ _id: batchId }, req.user);
    const batch = await Batch.findOne(batchScope);
    if (!batch) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }

    const targetDate = normalizeDate(date);
    if (!targetDate) {
      return res.status(400).json({ success: false, message: 'Invalid attendance date' });
    }

    // Deduplicate student records if any
    const seenStudents = new Set();
    const cleanRecords = [];
    for (const item of records) {
      if (item.student && !seenStudents.has(String(item.student))) {
        seenStudents.add(String(item.student));
        cleanRecords.push({
          student: item.student,
          status: ['present', 'absent', 'late', 'excused'].includes(item.status) ? item.status : 'present',
          remarks: item.remarks ? String(item.remarks).trim() : '',
        });
      }
    }

    const companyId = batch.company || (await getTenantCompanyId(req.user)) || null;

    // Atomic upsert to prevent duplicate attendance sheet for the batch & date
    const attendance = await StudentAttendance.findOneAndUpdate(
      { batch: batch._id, date: targetDate },
      {
        batch: batch._id,
        date: targetDate,
        records: cleanRecords,
        markedBy: req.user?._id,
        company: companyId,
        createdBy: req.user?._id || null,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    res.json({
      success: true,
      data: attendance,
      message: `Attendance for "${batch.name}" on ${targetDate.toISOString().slice(0, 10)} saved successfully`,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// GET /api/institute/attendance/history
exports.getAttendanceHistory = async (req, res) => {
  try {
    const { batchId, startDate, endDate } = req.query;
    let query = {};

    if (batchId) query.batch = batchId;
    if (startDate || endDate) {
      query.date = {};
      if (startDate) {
        const s = normalizeDate(startDate);
        if (!s) return res.status(400).json({ success: false, message: 'Invalid start date' });
        query.date.$gte = s;
      }
      if (endDate) {
        const e = normalizeDate(endDate);
        if (!e) return res.status(400).json({ success: false, message: 'Invalid end date' });
        query.date.$lte = e;
      }
    }

    query = await applyTenantScope(query, req.user);
    const history = await StudentAttendance.find(query)
      .populate('batch', 'name schedule')
      .populate('markedBy', 'name email')
      .sort({ date: -1 })
      .lean();

    const formatted = history.map((h) => {
      let present = 0;
      let absent = 0;
      let late = 0;
      let excused = 0;
      (h.records || []).forEach((r) => {
        if (r.status === 'present') present++;
        else if (r.status === 'absent') absent++;
        else if (r.status === 'late') late++;
        else if (r.status === 'excused') excused++;
      });
      const total = present + absent + late + excused;
      return {
        _id: h._id,
        batch: h.batch,
        date: h.date,
        markedBy: h.markedBy,
        totalStudents: total,
        present,
        absent,
        late,
        excused,
        attendanceRate: total > 0 ? Math.round(((present + late) / total) * 100) : 0,
      };
    });

    res.json({ success: true, data: formatted });
  } catch (error) {
    sendError(res, error);
  }
};
