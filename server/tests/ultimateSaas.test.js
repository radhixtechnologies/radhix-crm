const test = require('node:test');
const assert = require('node:assert/strict');

const { getDunningState, DEFAULT_GRACE_DAYS } = require('../utils/subscriptionEntitlements');
const saasBillingCtrl = require('../controllers/saasBillingController');
const { advanceDate } = require('../controllers/finance/recurringInvoiceController');
const runRecurringInvoiceJob = require('../jobs/recurringInvoiceJob');

test('getDunningState handles active, 3-day grace, expired, and suspended states', () => {
  const now = new Date('2026-12-23T10:00:00.000Z');
  assert.equal(DEFAULT_GRACE_DAYS, 3);

  const active = getDunningState({ status: 'active', currentPeriodEnd: '2026-12-30T00:00:00.000Z' }, now);
  assert.equal(active.state, 'active');
  assert.ok(active.daysRemaining >= 6);

  const grace = getDunningState({ status: 'active', currentPeriodEnd: '2026-12-22T09:00:00.000Z' }, now);
  assert.equal(grace.state, 'grace');
  assert.equal(grace.daysPastDue, 1);
  assert.equal(grace.graceDaysLeft, 2);

  const expired = getDunningState({ status: 'active', currentPeriodEnd: '2026-12-18T00:00:00.000Z' }, now);
  assert.equal(expired.state, 'expired');
  assert.equal(expired.graceDaysLeft, 0);

  const suspended = getDunningState({ status: 'cancelled', currentPeriodEnd: '2026-12-22T00:00:00.000Z' }, now);
  assert.equal(suspended.state, 'suspended');
});

test('all 7 Ultimate SaaS routers load cleanly', () => {
  const routeModules = [
    '../routes/saasBilling',
    '../routes/creditNotes',
    '../routes/recurringInvoices',
    '../routes/meetingScheduler',
    '../routes/warehouses',
    '../routes/approvalRules',
    '../routes/savedReports',
  ];
  for (const modPath of routeModules) {
    const router = require(modPath);
    assert.equal(typeof router, 'function', `Router ${modPath} should export an Express router`);
    assert.ok(Array.isArray(router.stack) && router.stack.length > 0, `Router ${modPath} should have routes`);
  }
});

test('meetingScheduler exposes public booking endpoints before protect middleware', () => {
  const { protect } = require('../middlewares/auth');
  const router = require('../routes/meetingScheduler');
  const firstPublicGet = router.stack.findIndex((layer) => layer.route?.path === '/public/:slug');
  const firstPublicPost = router.stack.findIndex((layer) => layer.route?.path === '/public/:slug/book');
  const firstProtect = router.stack.findIndex((layer) => !layer.route && layer.handle === protect);

  assert.ok(firstPublicGet >= 0, 'Expected GET /public/:slug route');
  assert.ok(firstPublicPost >= 0, 'Expected POST /public/:slug/book route');
  assert.ok(firstProtect > firstPublicGet && firstProtect > firstPublicPost, 'Public routes must mount BEFORE protect');
});

test('recurringInvoiceJob exports runner and advanceDate handles all cycles', () => {
  assert.equal(typeof runRecurringInvoiceJob, 'function');
  const start = new Date('2026-01-15T00:00:00.000Z');
  assert.equal(advanceDate(start, 'monthly').toISOString().slice(0, 7), '2026-02');
  assert.equal(advanceDate(start, 'quarterly').toISOString().slice(0, 7), '2026-04');
  assert.equal(advanceDate(start, 'yearly').toISOString().slice(0, 7), '2027-01');
});

test('saasBillingController.getAddonCatalog returns priced packs', () => {
  let payload = null;
  const res = {
    json(body) {
      payload = body;
      return this;
    },
  };
  saasBillingCtrl.getAddonCatalog({}, res);
  assert.equal(payload.success, true);
  assert.ok(Array.isArray(payload.data) && payload.data.length >= 4);
  for (const pack of payload.data) {
    assert.ok(pack.id && pack.label && Number(pack.amount) > 0);
  }
});
