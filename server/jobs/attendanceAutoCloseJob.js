const Attendance = require('../models/Attendance');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns a Date representing 23:59:00 IST on the IST calendar day of `checkInDate`.
 * Safe regardless of whether the host OS runs in UTC or IST.
 */
function computeIstEndOfDay(checkInDate) {
  const src = new Date(checkInDate);
  const istMs = src.getTime() + IST_OFFSET_MS;
  const ist = new Date(istMs);
  ist.setUTCHours(23, 59, 0, 0);
  return new Date(ist.getTime() - IST_OFFSET_MS);
}

/**
 * Closes any attendance check-ins left open (including today's when run at 11:59 PM IST)
 * so timers never run past midnight (193h+ bug).
 * Sets hoursWorked to 0 (conservative default) and tags notes so HR/employee can
 * submit an Attendance Regularisation request for exact checkout time.
 */
async function runAttendanceAutoClose(now = new Date()) {
  const refNow = now instanceof Date ? now : new Date(now);
  const stale = await Attendance.find({
    checkIn: { $exists: true, $ne: null, $lte: refNow },
    $or: [{ checkOut: null }, { checkOut: { $exists: false } }],
  })
    .select('_id checkIn notes status')
    .limit(500);

  let closedCount = 0;
  for (const att of stale) {
    const eod = computeIstEndOfDay(att.checkIn);
    const tag = '[Auto-closed at 11:59 PM IST: Missing checkout — submit regularisation to adjust hours]';
    const nextNotes = att.notes && att.notes.includes('[Auto-closed')
      ? att.notes
      : att.notes
        ? `${att.notes} | ${tag}`
        : tag;
    const nextStatus = att.status === 'absent' ? 'present' : att.status;
    await Attendance.updateOne(
      { _id: att._id },
      { $set: { checkOut: eod, hoursWorked: 0, notes: nextNotes, status: nextStatus } }
    ).catch((err) => console.error('[Cron:attendanceAutoClose] Update failed:', err.message));
    closedCount += 1;
  }

  if (closedCount > 0) {
    console.log(`[Cron:attendanceAutoClose] Auto-closed ${closedCount} open check-in(s) at 11:59 PM IST.`);
  }
  return { closedCount };
}

runAttendanceAutoClose.computeIstEndOfDay = computeIstEndOfDay;
module.exports = runAttendanceAutoClose;
