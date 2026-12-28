const test = require('node:test');
const assert = require('node:assert/strict');
const { computeGst3bSummary } = require('../controllers/finance/gstItcController');
const { findDuplicateGroups } = require('../controllers/sales/salesPlaybookController');
const { computeGrnItems, buildAmcVisitDates } = require('../controllers/operations/grnAndVisitorController');
const { computeStatutoryDeductions } = require('../controllers/hrm/statutoryAndLoansController');
const { computeLoyaltyTier, isSafeWebhookUrl, signWebhookPayload } = require('../controllers/ecosystemController');

test('all 5 Enterprise Phase 2 routers load cleanly', () => {
  const routes = [
    '../routes/gstItc',
    '../routes/salesPlaybooks',
    '../routes/grnVisitors',
    '../routes/statutoryLoans',
    '../routes/ecosystem',
  ];
  for (const r of routes) {
    const router = require(r);
    assert.equal(typeof router, 'function');
  }
});

test('computeGst3bSummary computes Output GST, ITC, Net Payable, and Excess Credit accurately', () => {
  const res = computeGst3bSummary(
    [{ subtotal: 100000, tax: 18000, gstDetails: { cgstAmount: 9000, sgstAmount: 9000, igstAmount: 0 } }],
    [{ baseAmount: 40000, gstAmount: 7200, tdsAmount: 400 }]
  );
  assert.equal(res.totalOutputGst, 18000);
  assert.equal(res.totalItc, 7200);
  assert.equal(res.netPayable, 10800);
  assert.equal(res.excessItcCredit, 0);
  assert.equal(res.totalTds, 400);

  const credit = computeGst3bSummary([], [{ baseAmount: 10000, gstAmount: 1800, tdsAmount: 0 }]);
  assert.equal(credit.netPayable, 0);
  assert.equal(credit.excessItcCredit, 1800);
});

test('findDuplicateGroups detects phone and email duplicates', () => {
  const groups = findDuplicateGroups([
    { _id: '1', name: 'Amit A', phone: '+91 98765-43210', email: 'a@example.com' },
    { _id: '2', name: 'Amit B', phone: '9876543210', email: 'b@example.com' },
    { _id: '3', name: 'Neha', phone: '9111111111', email: 'neha@example.com' },
    { _id: '4', name: 'Neha Dup', phone: '9222222222', email: 'NEHA@example.com' },
  ]);
  assert.equal(groups.length, 2);
});

test('computeGrnItems and buildAmcVisitDates compute totals and series dates', () => {
  const grn = computeGrnItems([{ name: 'Solar Panel', sku: 'SP-1', orderedQty: 10, receivedQty: 8, rate: 5000 }]);
  assert.equal(grn.totalValue, 40000);
  assert.equal(grn.items[0].receivedQty, 8);

  const dates = buildAmcVisitDates({ startDate: '2026-01-01', visits: 4, intervalDays: 90 });
  assert.equal(dates.length, 4);
  assert.ok(dates[3] > dates[0]);
});

test('computeStatutoryDeductions calculates PF cap, ESI eligibility, and PT accurately', () => {
  const high = computeStatutoryDeductions({ basicSalary: 30000, grossSalary: 50000 });
  assert.equal(high.pfWage, 15000);
  assert.equal(high.employeePf, 1800);
  assert.equal(high.esiEligible, false);
  assert.equal(high.employeeEsi, 0);
  assert.equal(high.professionalTax, 200);

  const low = computeStatutoryDeductions({ basicSalary: 12000, grossSalary: 18000 });
  assert.equal(low.employeePf, 1440);
  assert.equal(low.esiEligible, true);
  assert.equal(low.employeeEsi, Math.ceil(18000 * 0.0075));
});

test('ecosystem helpers enforce HTTPS SSRF protection, HMAC signing, and loyalty tiers', () => {
  assert.equal(computeLoyaltyTier(500), 'bronze');
  assert.equal(computeLoyaltyTier(1200), 'silver');
  assert.equal(computeLoyaltyTier(3500), 'gold');
  assert.equal(computeLoyaltyTier(12000), 'platinum');

  assert.equal(isSafeWebhookUrl('https://hooks.zapier.com/hooks/catch/123/abc'), true);
  assert.equal(isSafeWebhookUrl('http://hooks.zapier.com/test'), false);
  assert.equal(isSafeWebhookUrl('https://localhost:5000/hook'), false);
  assert.equal(isSafeWebhookUrl('https://127.0.0.1/hook'), false);
  assert.equal(isSafeWebhookUrl('https://10.0.0.5/hook'), false);

  const sig1 = signWebhookPayload('{"a":1}', 'sec');
  const sig2 = signWebhookPayload('{"a":1}', 'sec');
  assert.equal(sig1, sig2);
  assert.equal(sig1.length, 64);
});

test('ecosystemHooks pure helpers compute loyalty points, discount guard, and phone normalization', () => {
  const {
    normalizePhoneLast10,
    computeLoyaltyEarnPoints,
    checkDiscountGuard,
  } = require('../utils/ecosystemHooks');

  assert.equal(normalizePhoneLast10('+91 98765-43210'), '9876543210');
  assert.equal(normalizePhoneLast10('12345'), '');
  assert.equal(computeLoyaltyEarnPoints(12450), 124);
  assert.equal(computeLoyaltyEarnPoints(0), 0);

  const ok = checkDiscountGuard({ maxAllowedPercent: 10, appliedPercent: 8 });
  assert.equal(ok.allowed, true);
  assert.equal(ok.requiresApproval, false);

  const blocked = checkDiscountGuard({ maxAllowedPercent: 10, appliedPercent: 15.5 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.requiresApproval, true);
  assert.equal(blocked.excessPercent, 5.5);
});
