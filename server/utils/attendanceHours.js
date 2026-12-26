const MAX_LIVE_SHIFT_HOURS = 16;
const MS_PER_HOUR = 3600000;

/**
 * Compute worked hours safely for an attendance record.
 * - Closed sessions (checkIn + checkOut) compute real elapsed hours capped at 24h to guard corrupt data.
 * - Open sessions (checkIn without checkOut) only compute live hours if started within the last 16h;
 *   older unclosed check-ins return 0 hours and flag missingCheckout=true so stats never show 193h+.
 */
const computeCappedAttendanceHours = (record, nowMs = Date.now()) => {
  if (!record) return { hours: 0, missingCheckout: false, isLive: false };

  if (record.checkIn && record.checkOut) {
    const startMs = new Date(record.checkIn).getTime();
    const endMs = new Date(record.checkOut).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      return { hours: 0, missingCheckout: false, isLive: false };
    }
    const rawHours = (endMs - startMs) / MS_PER_HOUR;
    return {
      hours: Math.min(24, Math.max(0, Math.round(rawHours * 10) / 10)),
      missingCheckout: false,
      isLive: false,
    };
  }

  if (record.checkIn && !record.checkOut) {
    const startMs = new Date(record.checkIn).getTime();
    if (!Number.isFinite(startMs)) {
      return { hours: 0, missingCheckout: true, isLive: false };
    }
    const elapsedHours = (nowMs - startMs) / MS_PER_HOUR;
    if (elapsedHours < 0) {
      return { hours: 0, missingCheckout: false, isLive: true };
    }
    if (elapsedHours > MAX_LIVE_SHIFT_HOURS) {
      return { hours: 0, missingCheckout: true, isLive: false };
    }
    return {
      hours: Math.max(0, Math.round(elapsedHours * 10) / 10),
      missingCheckout: false,
      isLive: true,
    };
  }

  const stored = Number(record.hoursWorked) || 0;
  return {
    hours: Math.min(24, Math.max(0, Math.round(stored * 10) / 10)),
    missingCheckout: false,
    isLive: false,
  };
};

module.exports = {
  MAX_LIVE_SHIFT_HOURS,
  computeCappedAttendanceHours,
};
