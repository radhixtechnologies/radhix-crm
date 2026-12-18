const test = require('node:test');
const assert = require('node:assert/strict');
const { summarize } = require('../scripts/reviewPayroll');
test('payroll review flags old patterns without asserting a payment or disclosing identity', async () => {
  const base = { employee: 'private', year: 2026, month: 11, status: 'paid', basicSalary: 5000,
    grossSalary: 10000, deductions: 600, netSalary: 9400, paidAt: new Date('2026-11-27T18:30:00Z') };
  const result = await summarize([base, { ...base, paidAt: null }, { ...base, netSalary: 0, status: 'draft' },
    { ...base, paidAt: new Date('2026-11-30') }]);
  assert.deepEqual(result, { checked: 4, flagged: 3, counts: {
    legacyPattern: 1, missingPaymentDate: 1, amountMismatch: 1, unexpectedPaymentDate: 1,
  } });
});