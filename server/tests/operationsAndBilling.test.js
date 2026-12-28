const test = require('node:test');
const assert = require('node:assert/strict');

const challanCtrl = require('../controllers/deliveryChallanController');
const billableCtrl = require('../controllers/finance/billableBillingController');
const vaultCron = require('../jobs/vaultExpiryReminderJob');
const ticketSlaCron = require('../jobs/ticketSlaGuardJob');

test('delivery challans and billable billing routers load cleanly', () => {
  for (const p of ['../routes/deliveryChallans', '../routes/billableBilling']) {
    const router = require(p);
    assert.equal(typeof router, 'function');
    assert.ok(router.stack.length > 0);
  }
});

test('deliveryChallanController.computeChallanTotals computes item amounts and totalValue', () => {
  const res = challanCtrl.computeChallanTotals([
    { name: 'Panel A', quantity: 3, rate: 2500 },
    { name: 'Cable', quantity: 10, rate: 150 },
    { name: '', quantity: 5, rate: 100 },
  ]);
  assert.equal(res.items.length, 2);
  assert.equal(res.totalValue, 9000);
});

test('billableBillingController.computeBillableTotals sums hours, GST, and total accurately', () => {
  const out = billableCtrl.computeBillableTotals([4.5, 3.5, 2], 1000, 18);
  assert.equal(out.totalHours, 10);
  assert.equal(out.subtotal, 10000);
  assert.equal(out.tax, 1800);
  assert.equal(out.total, 11800);
});

test('vaultExpiryReminderJob and ticketSlaGuardJob evaluate SLAs and business hours accurately', () => {
  assert.equal(typeof vaultCron, 'function');
  assert.equal(typeof ticketSlaCron, 'function');

  // Sunday 2026-12-27 12:00 IST -> skipped
  assert.equal(ticketSlaCron.isWithinSupportHours(new Date('2026-12-27T06:30:00Z')), false);
  // Monday 2026-12-28 11:00 IST -> active
  assert.equal(ticketSlaCron.isWithinSupportHours(new Date('2026-12-28T05:30:00Z')), true);

  const now = new Date('2026-12-28T10:00:00Z');
  const breached = ticketSlaCron.evaluateTicketSla({ priority: 'urgent', createdAt: new Date('2026-12-28T05:00:00Z'), sla: {} }, now);
  assert.equal(breached.firstResponseBreached, true);
  assert.equal(breached.resolutionBreached, true);
});
