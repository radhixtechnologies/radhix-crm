const test = require('node:test');
const assert = require('node:assert/strict');

const { protect } = require('../middlewares/auth');
const customFieldCtrl = require('../controllers/customFieldController');
const dataCenterCtrl = require('../controllers/dataCenterController');

test('all 4 power SaaS routers load cleanly', () => {
  for (const p of ['../routes/customFields', '../routes/savedViews', '../routes/dataCenter', '../routes/referrals']) {
    const router = require(p);
    assert.equal(typeof router, 'function');
    assert.ok(router.stack.length > 0);
  }
});

test('referrals router exposes public click tracker before protect middleware', () => {
  const router = require('../routes/referrals');
  const pubIdx = router.stack.findIndex((l) => l.route?.path === '/public/track/:code');
  const protectIdx = router.stack.findIndex((l) => !l.route && l.handle === protect);
  assert.ok(pubIdx >= 0 && protectIdx > pubIdx);
});

test('customFieldController.toFieldKey normalizes arbitrary labels cleanly', () => {
  assert.equal(customFieldCtrl.toFieldKey('Plot Size (Sq Ft)!'), 'plot_size_sq_ft');
  assert.equal(customFieldCtrl.toFieldKey('  Loan Status  '), 'loan_status');
});

test('dataCenterController.calculateProration computes prorated GST upgrade cost accurately', () => {
  const result = dataCenterCtrl.calculateProration({ currentMonthly: 2000, newMonthly: 5000, daysRemaining: 15, cycleDays: 30 });
  assert.equal(result.proratedSubtotal, 1500);
  assert.equal(result.gst, 270);
  assert.equal(result.totalDueToday, 1770);

  const downgrade = dataCenterCtrl.calculateProration({ currentMonthly: 5000, newMonthly: 2000, daysRemaining: 10, cycleDays: 30 });
  assert.equal(downgrade.gst, 0);
  assert.ok(downgrade.proratedSubtotal < 0);
});
