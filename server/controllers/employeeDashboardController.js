const Attendance = require('../models/Attendance');
const Task = require('../models/Task');
const Leave = require('../models/Leave');
const LeaveBalance = require('../models/LeaveBalance');
const Payroll = require('../models/Payroll');
const PerformanceReview = require('../models/PerformanceReview');
const Timesheet = require('../models/Timesheet');
const attendanceService = require('../services/attendanceService');
const leaveBalanceService = require('../services/leaveBalanceService');
const attendanceRepository = require('../repositories/attendanceRepository');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const { asyncHandler } = require('../utils/asyncHandler');

const PENDING_TASK_STATUSES = new Set([
  'created',
  'pending',
  'in_progress',
  'in-progress',
  'rejected_by_admin',
  'rejected_by_superadmin',
]);

const COMPLETED_TASK_STATUSES = new Set([
  'completed',
  'approved_by_admin',
  'approved_by_superadmin',
]);

const roundHours = (hours) => Math.max(0, Math.round((Number(hours) || 0) * 10) / 10);

const computeRecordHours = (record, nowMs = Date.now()) => {
  if (!record) return 0;
  if (record.checkIn && !record.checkOut) {
    return roundHours((nowMs - new Date(record.checkIn).getTime()) / 3600000);
  }
  if (Number(record.hoursWorked) > 0) {
    return roundHours(record.hoursWorked);
  }
  if (record.checkIn && record.checkOut) {
    return roundHours((new Date(record.checkOut).getTime() - new Date(record.checkIn).getTime()) / 3600000);
  }
  return 0;
};

const extractLeaveBucket = (balanceDoc, key) => {
  if (!balanceDoc) return 0;
  if (balanceDoc.balances?.[key]?.available !== undefined) {
    return Number(balanceDoc.balances[key].available) || 0;
  }
  const total = Number(balanceDoc[key] ?? 0);
  const used = Number(balanceDoc.used?.[key] ?? 0);
  return Math.max(0, total - used);
};

const buildMonthBuckets = (now, count = 6) => {
  const buckets = [];
  for (let i = count - 1; i >= 0; i--) {
    const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    buckets.push({
      key: `${start.getFullYear()}-${start.getMonth()}`,
      label: start.toLocaleDateString('en-US', { month: 'short' }),
      start,
      end,
    });
  }
  return buckets;
};

exports.getEmployeeDashboard = asyncHandler(async (req, res) => {
  const employee = await ensureEmployeeForUser(req.user);
  if (!employee) {
    return res.status(200).json({
      success: true,
      data: {
        employeeId: null,
        employee: req.user,
        attendance: { today: null, monthlyHours: 0, monthlyDays: 0, trend: [], history: [] },
        tasks: { pending: 0, completed: 0, list: [], trend: [] },
        leaveBalance: { annual: 0, casual: 0, sick: 0, totalRemaining: 0 },
        recentLeaves: [],
        leaveUsageTrend: [],
        salarySlip: null,
        salarySlips: [],
        performance: null,
        recentTimesheets: [],
        monthlyTimesheetHours: 0,
      },
    });
  }

  const now = new Date();
  const nowMs = now.getTime();
  const currentYear = now.getFullYear();
  const monthStart = new Date(currentYear, now.getMonth(), 1);
  const monthEnd = new Date(currentYear, now.getMonth() + 1, 0, 23, 59, 59, 999);
  const sixMonthsStart = new Date(currentYear, now.getMonth() - 5, 1);

  const [
    todayResult,
    monthAttendanceRaw,
    allTasksRaw,
    leaveBalanceServiceRes,
    leaveBalanceFallback,
    recentLeavesRaw,
    sixMonthLeavesRaw,
    salarySlipsRaw,
    latestReviewRaw,
    recentTimesheetsRaw,
    monthTimesheetsRaw,
  ] = await Promise.all([
    attendanceService.getTodayStatus(employee._id.toString()).catch(() => ({ data: null })),
    Attendance.find({
      employee: employee._id,
      date: { $gte: monthStart, $lte: monthEnd },
    })
      .sort({ date: -1 })
      .lean(),
    Task.find({ assignedTo: employee._id })
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(100)
      .lean(),
    leaveBalanceService.getLeaveBalance(employee._id.toString(), currentYear, req.user).catch(() => null),
    LeaveBalance.findOne({ employee: employee._id, year: currentYear }).lean(),
    Leave.find({ employee: employee._id }).sort({ createdAt: -1 }).limit(20).lean(),
    Leave.find({
      employee: employee._id,
      status: 'approved',
      startDate: { $gte: sixMonthsStart },
    }).lean(),
    Payroll.find({ employee: employee._id }).sort({ year: -1, month: -1 }).limit(6).lean(),
    PerformanceReview.findOne({ employee: employee._id })
      .sort({ createdAt: -1 })
      .populate('appraisalCycle', 'name status')
      .lean(),
    Timesheet.find({ employee: employee._id }).sort({ date: -1 }).limit(10).lean(),
    Timesheet.find({
      employee: employee._id,
      date: { $gte: monthStart, $lte: monthEnd },
    }).lean(),
  ]);

  const monthAttendance = Array.isArray(monthAttendanceRaw) ? monthAttendanceRaw : [];
  let todayAtt = todayResult?.data || null;
  if (!todayAtt && monthAttendance.length > 0) {
    todayAtt = monthAttendance.find((rec) => attendanceRepository.isSameDay(rec.date, now)) || null;
  }

  const todayPlain = todayAtt && typeof todayAtt.toObject === 'function' ? todayAtt.toObject() : todayAtt;
  const todayHours = computeRecordHours(todayPlain, nowMs);
  const todayFormatted = todayPlain
    ? {
        _id: todayPlain._id,
        date: todayPlain.date,
        checkIn: todayPlain.checkIn || null,
        checkOut: todayPlain.checkOut || null,
        hoursWorked: todayHours,
        status: todayPlain.status === 'absent' && todayPlain.checkIn ? 'present' : (todayPlain.status || 'present'),
        isLate: Boolean(todayPlain.isLate),
        lateMinutes: Number(todayPlain.lateMinutes || 0),
      }
    : null;

  const historyMap = new Map();
  for (const rec of monthAttendance) {
    const hrs = computeRecordHours(rec, nowMs);
    historyMap.set(String(rec._id), {
      _id: rec._id,
      date: rec.date,
      checkIn: rec.checkIn || null,
      checkOut: rec.checkOut || null,
      status: rec.status === 'absent' && rec.checkIn ? 'present' : (rec.status || 'present'),
      hoursWorked: hrs,
      comments: rec.notes || '',
    });
  }
  if (todayFormatted?._id && !historyMap.has(String(todayFormatted._id))) {
    const todayDate = new Date(todayFormatted.date || now);
    if (todayDate >= monthStart && todayDate <= monthEnd) {
      historyMap.set(String(todayFormatted._id), {
        ...todayFormatted,
        comments: todayPlain?.notes || '',
      });
    }
  }

  const attendanceHistory = Array.from(historyMap.values()).sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );
  const monthlyHours = roundHours(attendanceHistory.reduce((sum, item) => sum + (Number(item.hoursWorked) || 0), 0));
  const monthlyDays = attendanceHistory.filter(
    (item) => ['present', 'late', 'wfh', 'half-day'].includes(item.status) || Boolean(item.checkIn)
  ).length;

  const attendanceTrend = attendanceHistory
    .slice(0, 14)
    .reverse()
    .map((item) => {
      const worked = Number(item.hoursWorked) || 0;
      const dt = new Date(item.date);
      return {
        day: dt.toLocaleDateString('en-US', { day: '2-digit', month: 'short' }),
        present: worked,
        absent: worked > 0 ? Math.max(0, roundHours(8 - worked)) : 8,
      };
    });

  const tasksList = Array.isArray(allTasksRaw) ? allTasksRaw : [];
  const pendingTasksCount = tasksList.filter((t) => PENDING_TASK_STATUSES.has(t.status)).length;
  const completedTasksCount = tasksList.filter((t) => COMPLETED_TASK_STATUSES.has(t.status)).length;

  const monthBuckets = buildMonthBuckets(now, 6);
  const taskTrend = monthBuckets.map((bucket) => {
    const inBucket = tasksList.filter((t) => {
      const dt = new Date(t.dueDate || t.createdAt || now);
      return dt >= bucket.start && dt <= bucket.end;
    });
    return {
      month: bucket.label,
      completed: inBucket.filter((t) => COMPLETED_TASK_STATUSES.has(t.status)).length,
      pending: inBucket.filter((t) => PENDING_TASK_STATUSES.has(t.status)).length,
    };
  });

  const balanceSource = leaveBalanceServiceRes?.data || leaveBalanceFallback;
  const annual = extractLeaveBucket(balanceSource, 'annual');
  const casual = extractLeaveBucket(balanceSource, 'casual');
  const sick = extractLeaveBucket(balanceSource, 'sick');
  const totalRemaining = annual + casual + sick;

  const recentLeaves = Array.isArray(recentLeavesRaw) ? recentLeavesRaw : [];
  const approvedLeaves = Array.isArray(sixMonthLeavesRaw) ? sixMonthLeavesRaw : [];
  const leaveUsageTrend = monthBuckets.map((bucket) => {
    const usedDays = approvedLeaves
      .filter((lv) => {
        const dt = new Date(lv.startDate || lv.createdAt);
        return dt >= bucket.start && dt <= bucket.end;
      })
      .reduce((sum, lv) => sum + (Number(lv.days || lv.totalDays || 1) || 0), 0);
    return {
      month: bucket.label,
      used: usedDays,
      remaining: totalRemaining,
    };
  });

  const salarySlips = Array.isArray(salarySlipsRaw) ? salarySlipsRaw : [];
  const salarySlip = salarySlips[0] || null;

  const ratingValue =
    latestReviewRaw?.finalRating ??
    latestReviewRaw?.managerAssessment?.overallRating ??
    latestReviewRaw?.managerAssessment?.rating ??
    latestReviewRaw?.selfAssessment?.rating ??
    null;

  const performance = latestReviewRaw
    ? {
        _id: latestReviewRaw._id,
        overallRating: ratingValue,
        cycle: latestReviewRaw.appraisalCycle?.name || latestReviewRaw.cycle || 'Active Cycle',
        status: latestReviewRaw.status || 'pending',
      }
    : null;

  const recentTimesheets = Array.isArray(recentTimesheetsRaw) ? recentTimesheetsRaw : [];
  const monthlyTimesheetHours = roundHours(
    (Array.isArray(monthTimesheetsRaw) ? monthTimesheetsRaw : []).reduce(
      (sum, item) => sum + (Number(item.hours) || 0),
      0
    )
  );

  res.json({
    success: true,
    data: {
      employeeId: employee._id,
      employeeCode: employee.employeeId || '',
      department: employee.department || '',
      designation: employee.designation || '',
      attendance: {
        today: todayFormatted,
        monthlyHours,
        monthlyDays,
        trend: attendanceTrend,
        history: attendanceHistory,
      },
      tasks: {
        pending: pendingTasksCount,
        completed: completedTasksCount,
        list: tasksList,
        trend: taskTrend,
      },
      leaveBalance: {
        annual,
        casual,
        sick,
        totalRemaining,
      },
      recentLeaves,
      leaveUsageTrend,
      salarySlip,
      salarySlips,
      performance,
      recentTimesheets,
      monthlyTimesheetHours,
    },
  });
});
