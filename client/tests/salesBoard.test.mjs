import test from 'node:test';
import assert from 'node:assert/strict';
import { totals, accountSummary, nextCall } from '../src/utils/salesBoard.mjs';

test('customer overview separates currencies, skips deleted deals and finds the latest note', () => {
  const summary = accountSummary({
    linkedDeals: [],
    deals: [{ value: 10 }, { currency: 'USD', value: 5 }, { value: 4, stage: 'closed-won' },
      { value: 3, status: 'lost' }, { value: 8, isDeleted: true }, null],
    notes: [{ addedAt: '2026-01-05' }, { addedAt: '2026-01-02' }],
  });
  assert.deepEqual(totals(summary.open), [['INR', 10], ['USD', 5]]);
  assert.deepEqual(totals(summary.won), [['INR', 4]]);
  assert.equal(summary.latest, Date.parse('2026-01-05'));
});

test('follow-up suggestions respect IST midnight, existing dates and closed leads', () => {
  const now = new Date('2026-04-30T18:30:00Z');
  const check = (status, followUpDate) => nextCall({ status, followUpDate, name: 'Demo' }, now);
  assert.equal(check('new').suggestion.scheduledDate, '2026-05-01');
  assert.equal(check('qualified').suggestion.scheduledDate, '2026-05-02');
  assert.equal(check('qualified', '2026-04-30').rank, 0);
  assert.equal(check('new', '2026-05-01').label, 'Due today');
  assert.equal(check('new', '2026-05-03').suggestion, undefined);
  assert.equal(check('converted'), null);
  assert.equal(check('lost'), null);
});
