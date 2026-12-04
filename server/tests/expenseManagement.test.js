const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

const Expense = require('../models/Expense');
const ActivityLog = require('../models/ActivityLog');
const financeController = require('../controllers/financeController');
const runRecurringExpenses = require('../jobs/recurringExpenses');
const { initializeLegacyRecurringExpenses } = require('../jobs/recurringExpenses');
const migrateExpenseTypes = require('../utils/expenseTypeMigration');
const {
  calculateNextRecurringDate,
  hasRecurringScheduleChanged,
  getRecurringScheduleFields,
} = require('../utils/expenseRecurrence');

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const stubMethods = (stubs) => {
  const originals = stubs.map(([obj, key]) => [obj, key, obj[key]]);
  stubs.forEach(([obj, key, implementation]) => {
    obj[key] = implementation;
  });
  return () => originals.reverse().forEach(([obj, key, original]) => {
    obj[key] = original;
  });
};

test('recurring dates preserve the original day and clamp to shorter months', () => {
  const jan31 = new Date('2024-01-31T00:00:00.000Z');
  assert.equal(calculateNextRecurringDate(jan31, 'monthly', 1).toISOString(), '2024-02-29T00:00:00.000Z');
  assert.equal(calculateNextRecurringDate(jan31, 'monthly', 2).toISOString(), '2024-03-31T00:00:00.000Z');
  assert.equal(calculateNextRecurringDate(jan31, 'monthly', 3).toISOString(), '2024-04-30T00:00:00.000Z');
  assert.equal(
    calculateNextRecurringDate(new Date('2024-02-29T00:00:00.000Z'), 'yearly', 1).toISOString(),
    '2025-02-28T00:00:00.000Z'
  );
});

test('recurrence setup clears scheduling fields for one-time expenses', () => {
  const schedule = getRecurringScheduleFields({
    isRecurring: true,
    recurringFrequency: 'quarterly',
    date: new Date('2026-01-15T00:00:00.000Z'),
  });
  assert.equal(schedule.recurringFrequency, 'quarterly');
  assert.equal(schedule.nextRecurringDate.toISOString(), '2026-04-15T00:00:00.000Z');
  assert.equal(schedule.recurringSequence, 0);

  assert.deepEqual(getRecurringScheduleFields({ isRecurring: false }), {
    recurringFrequency: 'none',
    recurringAnchorDate: null,
    recurringSequence: 0,
    nextRecurringDate: null,
  });
});

test('recurring schedule changes only when its date or frequency actually changes', () => {
  const expense = {
    isRecurring: true,
    recurringFrequency: 'monthly',
    date: new Date('2026-01-31T00:00:00.000Z'),
  };
  assert.equal(hasRecurringScheduleChanged(expense, { description: 'Updated vendor note' }), false);
  assert.equal(hasRecurringScheduleChanged(expense, { recurringFrequency: 'quarterly' }), true);
  assert.equal(hasRecurringScheduleChanged(expense, { isRecurring: 'false' }), true);
  assert.equal(hasRecurringScheduleChanged(expense, { date: '2026-02-01' }), true);
});

test('legacy expense scope migration handles office, deal-linked, and operational records', async () => {
  const migrationFilters = [];
  const restore = stubMethods([
    [Expense, 'updateMany', async (filter) => {
      migrationFilters.push(filter);
      return { modifiedCount: 1 };
    }],
  ]);
  const originalLog = console.log;
  console.log = () => {};

  try {
    assert.equal(await migrateExpenseTypes(), 3);
    assert.equal(migrationFilters.length, 3);
    assert.ok(migrationFilters[0].category.$in.includes('office-rent'));
    assert.ok(migrationFilters[1].$or.some((condition) => condition.category === 'vendor-payout'));
    assert.ok(migrationFilters[2].category.$in.includes('marketing'));
  } finally {
    console.log = originalLog;
    restore();
  }
});

test('regular Finance expense creation initializes office scope and the next recurring date', async () => {
  let createdExpense;
  const restore = stubMethods([
    [Expense, 'create', async (payload) => {
      createdExpense = payload;
      return payload;
    }],
    [ActivityLog, 'create', async () => ({})],
  ]);

  try {
    const res = createMockRes();
    await financeController.createExpense({
      user: { _id: new mongoose.Types.ObjectId(), role: { slug: 'super_admin' } },
      body: {
        title: 'Office Rent',
        category: 'office-rent',
        vendor: 'Landlord',
        amount: 25000,
        taxRate: 18,
        date: '2026-01-31',
        isRecurring: true,
        recurringFrequency: 'monthly',
        status: 'pending',
      },
      ip: '127.0.0.1',
    }, res);

    assert.equal(res.statusCode, 201);
    assert.equal(createdExpense.expenseType, 'office');
    assert.equal(createdExpense.recurringAnchorDate.toISOString(), '2026-01-31T00:00:00.000Z');
    assert.equal(createdExpense.nextRecurringDate.toISOString(), '2026-02-28T00:00:00.000Z');
    assert.equal(createdExpense.createdBy.toString(), res.body.data.createdBy.toString());
  } finally {
    restore();
  }
});

test('expense listing applies search, scope, vendor, date, and pagination filters', async () => {
  let findFilter;
  let skipAmount;
  let limitAmount;
  let aggregateMatch;
  const chain = {
    populate() { return this; },
    sort() { return this; },
    skip(value) { skipAmount = value; return this; },
    limit(value) { limitAmount = value; return this; },
    then(resolve, reject) { return Promise.resolve([{ _id: 'expense-1' }]).then(resolve, reject); },
  };
  const restore = stubMethods([
    [Expense, 'find', (filter) => {
      findFilter = filter;
      return chain;
    }],
    [Expense, 'countDocuments', async () => 27],
    [Expense, 'aggregate', async (pipeline) => {
      aggregateMatch = pipeline[0].$match;
      return [{ totalAmount: 1250, paidCount: 2, approvedCount: 1, pendingCount: 4 }];
    }],
  ]);

  try {
    const res = createMockRes();
    await financeController.getExpenses({
      user: { _id: new mongoose.Types.ObjectId(), role: { slug: 'super_admin' } },
      query: {
        page: '2',
        limit: '25',
        search: 'Rent.*',
        vendor: 'Landlord',
        expenseType: 'office',
        isRecurring: 'true',
        dateFrom: '2026-01-01',
        dateTo: '2026-01-31',
      },
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.total, 27);
    assert.equal(res.body.pages, 2);
    assert.equal(res.body.page, 2);
    assert.equal(skipAmount, 25);
    assert.equal(limitAmount, 25);
    assert.equal(findFilter.expenseType, 'office');
    assert.equal(findFilter.isRecurring, true);
    assert.equal(findFilter.vendor.$regex, 'Landlord');
    assert.equal(findFilter.$or[0].title.$regex, 'Rent\\.\\*');
    assert.equal(findFilter.date.$gte.toISOString(), '2026-01-01T00:00:00.000Z');
    assert.equal(findFilter.date.$lte.toISOString(), '2026-01-31T23:59:59.999Z');
    assert.equal(aggregateMatch, findFilter);
  } finally {
    restore();
  }
});

test('recurring expense job creates due entries once and leaves them pending', async () => {
  const source = {
    _id: new mongoose.Types.ObjectId(),
    company: new mongoose.Types.ObjectId(),
    createdBy: new mongoose.Types.ObjectId(),
    title: 'Office Rent',
    category: 'office-rent',
    expenseType: 'office',
    vendor: 'Landlord',
    amount: 25000,
    taxRate: 0,
    date: new Date('2024-01-31T00:00:00.000Z'),
    recurringAnchorDate: new Date('2024-01-31T00:00:00.000Z'),
    recurringSequence: 0,
    recurringFrequency: 'monthly',
    isRecurring: true,
    nextRecurringDate: new Date('2024-02-29T00:00:00.000Z'),
  };
  const entries = [];
  const restore = stubMethods([
    [Expense, 'find', (filter) => ({
      select() { return this; },
      lean: async () => (filter.nextRecurringDate === null
        ? []
        : source.nextRecurringDate <= new Date('2024-03-31T23:59:59.999Z') ? [{ _id: source._id }] : []),
    })],
    [Expense, 'findById', () => ({ lean: async () => ({ ...source }) })],
    [Expense, 'create', async (entry) => {
      entries.push(entry);
      return entry;
    }],
    [Expense, 'updateOne', async (filter, update) => {
      if (source.nextRecurringDate.getTime() !== filter.nextRecurringDate.getTime()) {
        return { modifiedCount: 0 };
      }
      source.recurringSequence = update.$set.recurringSequence;
      source.nextRecurringDate = update.$set.nextRecurringDate;
      return { modifiedCount: 1 };
    }],
  ]);

  try {
    const now = new Date('2024-03-31T23:59:59.999Z');
    assert.equal(await runRecurringExpenses(now), 2);
    assert.deepEqual(entries.map((entry) => entry.recurringPeriod), ['2024-02-29', '2024-03-31']);
    assert.ok(entries.every((entry) => entry.status === 'pending' && entry.isRecurring === false));
    assert.equal(source.recurringSequence, 2);
    assert.equal(source.nextRecurringDate.toISOString(), '2024-04-30T00:00:00.000Z');
    assert.equal(await runRecurringExpenses(now), 0);
    assert.equal(entries.length, 2);
  } finally {
    restore();
  }
});

test('legacy recurring templates get a future schedule without backfilling old periods', async () => {
  let update;
  const legacyTemplate = {
    _id: new mongoose.Types.ObjectId(),
    date: new Date('2024-01-31T00:00:00.000Z'),
    recurringFrequency: 'monthly',
  };
  const restore = stubMethods([
    [Expense, 'find', (filter) => ({
      select() { return this; },
      lean: async () => (filter.nextRecurringDate === null ? [legacyTemplate] : []),
    })],
    [Expense, 'updateOne', async (filter, updateDoc) => {
      update = { filter, update: updateDoc };
      return { modifiedCount: 1 };
    }],
  ]);

  try {
    await initializeLegacyRecurringExpenses(new Date('2024-03-31T23:59:59.999Z'));
    assert.equal(update.filter._id, legacyTemplate._id);
    assert.equal(update.update.$set.recurringSequence, 2);
    assert.equal(update.update.$set.nextRecurringDate.toISOString(), '2024-04-30T00:00:00.000Z');
  } finally {
    restore();
  }
});
