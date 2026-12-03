const Expense = require('../models/Expense');
const { calculateNextRecurringDate } = require('../utils/expenseRecurrence');

const DUPLICATE_KEY_ERROR = 11000;

const initializeLegacyRecurringExpenses = async (now) => {
  const legacyTemplates = await Expense.find({
    isRecurring: true,
    recurringFrequency: { $in: ['monthly', 'quarterly', 'yearly'] },
    nextRecurringDate: null,
  }).select('_id date recurringAnchorDate recurringFrequency').lean();

  for (const template of legacyTemplates) {
    const anchorDate = template.recurringAnchorDate || template.date;
    let sequence = 1;
    let nextDate = calculateNextRecurringDate(anchorDate, template.recurringFrequency, sequence);

    while (nextDate && nextDate <= now) {
      sequence += 1;
      nextDate = calculateNextRecurringDate(anchorDate, template.recurringFrequency, sequence);
    }

    if (!nextDate) {
      console.error(`[Recurring Expense] Invalid legacy recurrence configuration for expense ${template._id}`);
      continue;
    }

    await Expense.updateOne(
      { _id: template._id, isRecurring: true, nextRecurringDate: null },
      {
        $set: {
          recurringAnchorDate: anchorDate,
          recurringSequence: sequence - 1,
          nextRecurringDate: nextDate,
          updatedAt: new Date(),
        },
      }
    );
  }
};

const runRecurringExpenses = async (now = new Date()) => {
  await initializeLegacyRecurringExpenses(now);

  const dueTemplates = await Expense.find({
    isRecurring: true,
    recurringFrequency: { $in: ['monthly', 'quarterly', 'yearly'] },
    nextRecurringDate: { $lte: now },
  }).select('_id').lean();

  let created = 0;
  for (const { _id } of dueTemplates) {
    while (true) {
      const source = await Expense.findById(_id).lean();
      if (!source?.isRecurring || !source.nextRecurringDate) break;

      const occurrenceDate = new Date(source.nextRecurringDate);
      if (occurrenceDate > now) break;

      const nextSequence = (Number(source.recurringSequence) || 0) + 1;
      const nextDate = calculateNextRecurringDate(
        source.recurringAnchorDate || source.date,
        source.recurringFrequency,
        nextSequence + 1
      );
      if (!nextDate) {
        console.error(`[Recurring Expense] Invalid recurrence configuration for expense ${source._id}`);
        break;
      }

      const period = occurrenceDate.toISOString().slice(0, 10);
      try {
        await Expense.create({
          company: source.company || null,
          relatedDeal: source.relatedDeal || null,
          expenseType: source.expenseType,
          title: source.title,
          category: source.category,
          vendor: source.vendor,
          paymentMethod: source.paymentMethod || 'Bank Transfer',
          reference: '',
          isRecurring: false,
          recurringFrequency: 'none',
          amount: Number(source.amount) || 0,
          taxRate: Number(source.taxRate) || 0,
          date: occurrenceDate,
          description: source.description || '',
          receipt: undefined,
          createdBy: source.createdBy,
          status: 'pending',
          recurringSource: source._id,
          recurringPeriod: period,
        });
        created += 1;
      } catch (error) {
        if (error.code !== DUPLICATE_KEY_ERROR) throw error;
      }

      await Expense.updateOne(
        { _id: source._id, nextRecurringDate: source.nextRecurringDate },
        { $set: { recurringSequence: nextSequence, nextRecurringDate: nextDate, updatedAt: new Date() } }
      );
    }
  }

  console.log(`[Recurring Expense] Scheduled run completed. New entries: ${created}`);
  return created;
};

module.exports = runRecurringExpenses;
module.exports.initializeLegacyRecurringExpenses = initializeLegacyRecurringExpenses;
