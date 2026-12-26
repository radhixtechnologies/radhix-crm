const Attendance = require('../models/Attendance');

/**
 * Closes any attendance check-ins left open from previous days so timers never hit 193h+.
 * Sets hoursWorked to 0 (safe conservative default) and notes missing checkout so HR/employee
 * can submit an Attendance Regularisation request for exact checkout time.
 */
async function runAttendanceAutoClose() {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const stale = await Attendance.find({
    checkIn: { $exists: true, $ne: null, $lt: startOfToday },
    $or: [{ checkOut: null }, { checkOut: { $exists: false } }],
  })
    .select('_id checkIn notes status')
    .limit(500);

  let closedCount = 0;
  for (const att of stale) {
    const checkInDate = new Date(att.checkIn);
    const eod = new Date(checkInDate);
    eod.setHours(23, 59, 0, 0);
    att.checkOut = eod;
    att.hoursWorked = 0;
    const tag = '[Auto-closed: Missing checkout — submit regularisation to adjust hours]';
    att.notes = att.notes ? `${att.notes} | ${tag}` : tag;
    if (att.status === 'absent') att.status = 'present';
    await att.save().catch(() => {});
    closedCount += 1;
  }

  if (closedCount > 0) {
    console.log(`[Cron:attendanceAutoClose] Closed ${closedCount} stale prior-day check-in(s).`);
  }
  return { closedCount };
}

module.exports = runAttendanceAutoClose;
