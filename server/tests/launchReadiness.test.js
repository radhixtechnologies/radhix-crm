const { test } = require('node:test');
const assert = require('node:assert/strict');
const realtimeHub = require('../utils/realtimeHub');
const cronRegistry = require('../utils/cronRegistry');
const storageProvider = require('../utils/storageProvider');
const WebhookLog = require('../models/WebhookLog');
const launchOpsController = require('../controllers/launchOpsController');
const publicWidgetController = require('../controllers/publicWidgetController');
const publicWidgetRouter = require('../routes/publicWidget');
const launchOpsRouter = require('../routes/launchOps');

const makeRes = () => {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: null,
    setHeader(k, v) { headers[k.toLowerCase()] = v; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    send(payload) { this.body = payload; return this; },
  };
};

test('realtimeHub issues single-use tickets and rejects replay', () => {
  const ticket = realtimeHub.issueStreamTicket({
    companyId: '507f1f77bcf86cd799439011',
    userId: '507f1f77bcf86cd799439012',
    role: 'admin',
  });
  assert.equal(typeof ticket, 'string');
  assert.ok(ticket.length >= 32);

  const first = realtimeHub.consumeStreamTicket(ticket);
  assert.equal(first.companyKey, '507f1f77bcf86cd799439011');
  assert.equal(first.role, 'admin');

  const second = realtimeHub.consumeStreamTicket(ticket);
  assert.equal(second, null, 'ticket must be single-use');
});

test('cronRegistry tracks ok and failed runs cleanly', async () => {
  const okRunner = cronRegistry.wrapCronJob('testOkJob', '*/5 * * * *', async () => 'done');
  await okRunner();
  const failRunner = cronRegistry.wrapCronJob('testFailJob', '0 9 * * *', async () => {
    throw new Error('simulated failure');
  });
  await failRunner();

  const snap = cronRegistry.getCronSnapshot();
  const okItem = snap.find((c) => c.name === 'testOkJob');
  const failItem = snap.find((c) => c.name === 'testFailJob');
  assert.equal(okItem.lastStatus, 'ok');
  assert.equal(okItem.runCount, 1);
  assert.equal(failItem.lastStatus, 'error');
  assert.match(failItem.lastError, /simulated failure/);
});

test('storageProvider returns safe config summary without exposing secrets', () => {
  const summary = storageProvider.getStorageConfigSummary();
  assert.ok(['local-disk', 's3-compatible-configured'].includes(summary.activeProvider));
  assert.equal('secretAccessKey' in summary, false);
  assert.equal('accessKeyId' in summary, false);
});

test('WebhookLog schema enforces required provider and status enum', () => {
  const doc = new WebhookLog({ provider: 'meta-ads', status: 'success', payloadSummary: 'ok' });
  const err = doc.validateSync();
  assert.equal(err, undefined);

  const bad = new WebhookLog({ provider: 'meta-ads', status: 'unknown_status' });
  assert.ok(bad.validateSync()?.errors?.status);
});

test('launchOpsController public info and client error endpoints respond safely', async () => {
  const infoRes = makeRes();
  await launchOpsController.getPlatformPublicInfo({}, infoRes);
  assert.equal(infoRes.body?.success, true);
  assert.ok(infoRes.body?.data?.appName);
  assert.equal('JWT_SECRET' in infoRes.body.data, false);

  const errRes = makeRes();
  await launchOpsController.reportClientError(
    { body: { kind: 'react_boundary', route: '/sales/leads', message: 'Chunk load failed' } },
    errRes
  );
  assert.equal(errRes.body?.success, true);
  assert.match(errRes.body?.refId || '', /^ERR-/);
});

test('serveWidgetScript returns embeddable JS with CORP cross-origin header', () => {
  const res = makeRes();
  publicWidgetController.serveWidgetScript({}, res);
  assert.match(res.headers['content-type'] || '', /javascript/);
  assert.equal(res.headers['cross-origin-resource-policy'], 'cross-origin');
  assert.match(String(res.body || ''), /data-company-id/);
});

test('publicWidget and launchOps routers register static paths before dynamic :id params', () => {
  const pathsOf = (router) => router.stack.filter((l) => l.route).map((l) => l.route.path);
  const widgetPaths = pathsOf(publicWidgetRouter);
  assert.ok(widgetPaths.indexOf('/widget.js') < widgetPaths.indexOf('/:companyId/config'));
  assert.ok(widgetPaths.indexOf('/settings/me') < widgetPaths.indexOf('/:companyId/config'));

  const launchPaths = pathsOf(launchOpsRouter);
  assert.ok(launchPaths.includes('/ops-health/summary-export'));
  assert.ok(launchPaths.includes('/public/demo-request'));
});
