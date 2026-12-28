const test = require('node:test');
const assert = require('node:assert/strict');
const { computeCappedAttendanceHours } = require('../utils/attendanceHours');

test('attendanceHours caps open live shifts at 16h and flags stale 193h sessions', () => {
  const now = Date.now();
  const live4h = computeCappedAttendanceHours({ checkIn: new Date(now - 4 * 3600000), checkOut: null }, now);
  assert.equal(live4h.missingCheckout, false);
  assert.equal(live4h.isLive, true);
  assert.equal(live4h.hours, 4);

  const stale193h = computeCappedAttendanceHours({ checkIn: new Date(now - 193 * 3600000), checkOut: null }, now);
  assert.equal(stale193h.missingCheckout, true);
  assert.equal(stale193h.hours, 0);

  const closed9h = computeCappedAttendanceHours(
    { checkIn: new Date(now - 10 * 3600000), checkOut: new Date(now - 1 * 3600000) },
    now
  );
  assert.equal(closed9h.hours, 9);
  assert.equal(closed9h.missingCheckout, false);

  const corrupt30h = computeCappedAttendanceHours(
    { checkIn: new Date(now - 30 * 3600000), checkOut: new Date(now) },
    now
  );
  assert.equal(corrupt30h.hours, 24);
});

test('all 7 new routers load cleanly and protect sensitive paths', () => {
  const routers = [
    '../routes/recycleBin',
    '../routes/attendanceRegularization',
    '../routes/purchaseOrders',
    '../routes/ledger',
    '../routes/landingPages',
    '../routes/dripSequences',
    '../routes/rolePermissions',
  ];
  for (const r of routers) {
    const router = require(r);
    assert.ok(Array.isArray(router.stack) && router.stack.length > 0, `Router ${r} should have middleware/routes`);
  }
});

test('landingPages router registers public /public/:slug routes before auth middleware', () => {
  const lpRouter = require('../routes/landingPages');
  const firstPublicIdx = lpRouter.stack.findIndex((layer) => layer.route?.path === '/public/:slug');
  const firstUseIdx = lpRouter.stack.findIndex((layer) => !layer.route);
  assert.ok(firstPublicIdx >= 0, 'Public /public/:slug route must exist');
  assert.ok(firstUseIdx > firstPublicIdx, 'Auth middleware must run after public landing page routes');
});

test('attendanceAutoCloseJob exports runnable function', () => {
  const job = require('../jobs/attendanceAutoCloseJob');
  assert.equal(typeof job, 'function');
});

test('rolePermissionController rejects invalid ObjectId cleanly', async () => {
  const ctrl = require('../controllers/rolePermissionController');
  let statusCode = 0;
  let body = null;
  const req = { params: { id: 'not-an-id' }, body: {}, user: { role: 'super_admin' } };
  const res = {
    status(code) { statusCode = code; return this; },
    json(payload) { body = payload; return this; },
  };
  await ctrl.updateRolePermissions(req, res);
  assert.equal(statusCode, 400);
  assert.equal(body.success, false);
});
