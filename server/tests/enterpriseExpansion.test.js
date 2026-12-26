const test = require('node:test');
const assert = require('node:assert/strict');

const roasCtrl = require('../controllers/roasController');
const rfqCtrl = require('../controllers/finance/rfqController');
const vaultCtrl = require('../controllers/vaultController');
const lmsCtrl = require('../controllers/hrm/lmsController');
const { convertCurrency, formatCurrency } = require('../utils/currency');
const runLeadSlaEscalation = require('../jobs/leadSlaEscalation');

test('all 5 enterprise expansion routers load cleanly', () => {
  for (const p of ['../routes/roas', '../routes/rfq', '../routes/vault', '../routes/serviceJobs', '../routes/lms']) {
    const router = require(p);
    assert.equal(typeof router, 'function');
    assert.ok(router.stack.length > 0);
  }
});

test('roasController.computeRoasMetrics calculates CPL, conversion rate, and ROAS', () => {
  const m = roasCtrl.computeRoasMetrics({ spend: 20000, leads: 50, wonCount: 5, revenue: 100000 });
  assert.equal(m.cpl, 400);
  assert.equal(m.conversionRate, 10);
  assert.equal(m.roas, 5);
});

test('rfqController.computeQuoteTotal calculates subtotal, GST, and total accurately', () => {
  const out = rfqCtrl.computeQuoteTotal(2500, 4, 18);
  assert.equal(out.subtotal, 10000);
  assert.equal(out.tax, 1800);
  assert.equal(out.total, 11800);
});

test('vaultController.getExpiryState flags expired, expiring_soon, and valid accurately', () => {
  const now = new Date('2026-12-26T00:00:00Z');
  assert.equal(vaultCtrl.getExpiryState('2026-12-20T00:00:00Z', 30, now).state, 'expired');
  assert.equal(vaultCtrl.getExpiryState('2027-01-10T00:00:00Z', 30, now).state, 'expiring_soon');
  assert.equal(vaultCtrl.getExpiryState('2027-06-01T00:00:00Z', 30, now).state, 'valid');
});

test('lmsController.gradeQuiz grades answers and enforces passing threshold', () => {
  const qs = [{ correctIndex: 1 }, { correctIndex: 0 }, { correctIndex: 2 }, { correctIndex: 1 }];
  const passRes = lmsCtrl.gradeQuiz(qs, [1, 0, 2, 0], 75);
  assert.equal(passRes.correctCount, 3);
  assert.equal(passRes.scorePercent, 75);
  assert.equal(passRes.passed, true);

  const failRes = lmsCtrl.gradeQuiz(qs, [0, 0, 0, 0], 75);
  assert.equal(failRes.scorePercent, 25);
  assert.equal(failRes.passed, false);
});

test('currency helper converts and formats INR, USD, AED, EUR', () => {
  assert.equal(convertCurrency(100, 'USD', 'INR'), 8400);
  assert.equal(convertCurrency(8400, 'INR', 'USD'), 100);
  assert.equal(formatCurrency(150000, 'INR'), '₹1,50,000');
  assert.equal(formatCurrency(1500, 'USD'), '$1,500');
});

test('leadSlaEscalation exports runnable business-hours aware function', () => {
  assert.equal(typeof runLeadSlaEscalation, 'function');
});
