const FREQUENCY_MONTHS = {
  monthly: 1,
  quarterly: 3,
  yearly: 12,
};

const calculateNextRecurringDate = (anchorDate, frequency, occurrenceNumber = 1) => {
  const anchor = new Date(anchorDate);
  const monthsPerOccurrence = FREQUENCY_MONTHS[frequency];

  if (Number.isNaN(anchor.getTime()) || !monthsPerOccurrence || occurrenceNumber < 1) {
    return null;
  }

  const targetMonthIndex = anchor.getUTCMonth() + (monthsPerOccurrence * occurrenceNumber);
  const targetYear = anchor.getUTCFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const targetDay = Math.min(anchor.getUTCDate(), lastDayOfTargetMonth);

  return new Date(Date.UTC(
    targetYear,
    targetMonth,
    targetDay,
    anchor.getUTCHours(),
    anchor.getUTCMinutes(),
    anchor.getUTCSeconds(),
    anchor.getUTCMilliseconds()
  ));
};

const normalizeRecurringFlag = (value) => value === true || value === 'true';

const hasRecurringScheduleChanged = (expense, updates) => {
  if (
    updates.isRecurring !== undefined &&
    normalizeRecurringFlag(updates.isRecurring) !== Boolean(expense.isRecurring)
  ) {
    return true;
  }
  if (
    updates.recurringFrequency !== undefined &&
    updates.recurringFrequency !== expense.recurringFrequency
  ) {
    return true;
  }
  if (updates.date !== undefined) {
    const newDate = new Date(updates.date).getTime();
    const currentDate = new Date(expense.date).getTime();
    return newDate !== currentDate;
  }
  return false;
};

const getRecurringScheduleFields = ({ isRecurring, recurringFrequency, date }) => {
  if (!normalizeRecurringFlag(isRecurring)) {
    return {
      recurringFrequency: 'none',
      recurringAnchorDate: null,
      recurringSequence: 0,
      nextRecurringDate: null,
    };
  }

  const frequency = FREQUENCY_MONTHS[recurringFrequency] ? recurringFrequency : 'monthly';
  const anchorDate = new Date(date || Date.now());
  const nextRecurringDate = calculateNextRecurringDate(anchorDate, frequency);
  if (!nextRecurringDate) {
    throw new Error('A valid expense date is required for recurring expenses');
  }

  return {
    recurringFrequency: frequency,
    recurringAnchorDate: anchorDate,
    recurringSequence: 0,
    nextRecurringDate,
  };
};

module.exports = {
  calculateNextRecurringDate,
  hasRecurringScheduleChanged,
  getRecurringScheduleFields,
  normalizeRecurringFlag,
};
