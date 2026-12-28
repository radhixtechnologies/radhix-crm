const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

const toIstParts = (date) => {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  return {
    year: ist.getUTCFullYear(),
    month: ist.getUTCMonth(),
    day: ist.getUTCDate(),
    dayOfWeek: ist.getUTCDay(), // 0 = Sunday
    minutes: ist.getUTCHours() * 60 + ist.getUTCMinutes(),
    isoDate: ist.toISOString().slice(0, 10),
  };
};

const isWorkingDay = (date, { holidays = [], workDays = [1, 2, 3, 4, 5, 6] } = {}) => {
  const { dayOfWeek, isoDate } = toIstParts(date);
  if (!workDays.includes(dayOfWeek)) return false;
  if (holidays.includes(isoDate)) return false;
  return true;
};

/**
 * Compute SLA deadline skipping Sundays, holidays, and non-business hours (default 09:30–19:00 IST).
 */
const addBusinessMinutes = (startDate, minutesToAdd, options = {}) => {
  const {
    startMinutes = 9 * 60 + 30,
    endMinutes = 19 * 60,
    holidays = [],
    workDays = [1, 2, 3, 4, 5, 6],
  } = options;

  let remaining = Math.max(0, Math.round(Number(minutesToAdd) || 0));
  let cursor = new Date(startDate instanceof Date ? startDate.getTime() : startDate);
  if (Number.isNaN(cursor.getTime())) throw new Error('Invalid SLA start date');
  if (remaining === 0) return cursor;

  let guard = 0;
  while (remaining > 0 && guard < 400) {
    guard += 1;
    const parts = toIstParts(cursor);
    if (!isWorkingDay(cursor, { holidays, workDays }) || parts.minutes >= endMinutes) {
      // Jump to next day at startMinutes IST
      const nextDayUtc = Date.UTC(parts.year, parts.month, parts.day + 1, 0, startMinutes) - IST_OFFSET_MS;
      cursor = new Date(nextDayUtc);
      continue;
    }
    if (parts.minutes < startMinutes) {
      const sameDayStartUtc = Date.UTC(parts.year, parts.month, parts.day, 0, startMinutes) - IST_OFFSET_MS;
      cursor = new Date(sameDayStartUtc);
      continue;
    }
    const availableToday = endMinutes - parts.minutes;
    if (remaining <= availableToday) {
      cursor = new Date(cursor.getTime() + remaining * 60000);
      remaining = 0;
    } else {
      remaining -= availableToday;
      const nextDayUtc = Date.UTC(parts.year, parts.month, parts.day + 1, 0, startMinutes) - IST_OFFSET_MS;
      cursor = new Date(nextDayUtc);
    }
  }
  return cursor;
};

module.exports = { isWorkingDay, addBusinessMinutes, toIstParts };
