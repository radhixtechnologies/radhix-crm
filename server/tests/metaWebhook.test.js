const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

const WebhookLog = require('../models/WebhookLog');
const Lead = require('../models/Lead');
const metaCtrl = require('../controllers/metaLeadWebhookController');
const salesRouter = require('../routes/sales');

test('receiveWebhook rejects and logs 401 when META_APP_SECRET is missing', async () => {
  const prevSecret = process.env.META_APP_SECRET;
  const prevAllow = process.env.META_ALLOW_UNSIGNED;
  const origCreate = WebhookLog.create;
  const logged = [];
  WebhookLog.create = (doc) => {
    logged.push(doc);
    return Promise.resolve(doc);
  };
  delete process.env.META_APP_SECRET;
  delete process.env.META_ALLOW_UNSIGNED;

  try {
    let statusSent = null;
    const req = {
      body: Buffer.from(JSON.stringify({ object: 'page', entry: [] })),
      get: () => undefined,
    };
    const res = {
      sendStatus(code) {
        statusSent = code;
        return this;
      },
    };
    await metaCtrl.receiveWebhook(req, res);
    assert.equal(statusSent, 401);
    assert.equal(logged.length, 1);
    assert.equal(logged[0].status, 'failed');
    assert.equal(logged[0].statusCode, 401);
    assert.match(logged[0].errorMessage, /META_APP_SECRET/);
  } finally {
    WebhookLog.create = origCreate;
    if (prevSecret !== undefined) process.env.META_APP_SECRET = prevSecret;
    if (prevAllow !== undefined) process.env.META_ALLOW_UNSIGNED = prevAllow;
  }
});

test('hasValidSignature validates HMAC-SHA256 accurately', () => {
  const prevSecret = process.env.META_APP_SECRET;
  process.env.META_APP_SECRET = 'test_meta_secret_12345';
  try {
    const raw = Buffer.from('{"object":"page","entry":[]}');
    const goodSig = 'sha256=' + crypto.createHmac('sha256', 'test_meta_secret_12345').update(raw).digest('hex');
    const badSig = 'sha256=' + '0'.repeat(64);
    assert.equal(metaCtrl.hasValidSignature(raw, goodSig), true);
    assert.equal(metaCtrl.hasValidSignature(raw, badSig), false);
    assert.equal(metaCtrl.hasValidSignature(raw, undefined), false);
  } finally {
    if (prevSecret === undefined) delete process.env.META_APP_SECRET;
    else process.env.META_APP_SECRET = prevSecret;
  }
});

test('isMetaTestPing detects Meta developer console test pings and ignores real leads', () => {
  assert.equal(metaCtrl.isMetaTestPing({ leadgen_id: '444444444444' }, '123456'), true);
  assert.equal(metaCtrl.isMetaTestPing({ leadgen_id: '987654321098765' }, '0'), true);
  assert.equal(metaCtrl.isMetaTestPing({ leadgen_id: '987654321098765' }, '1029384756'), false);
});

test('receiveWebhook logs skippedPages when META_PAGE_ID mismatches real entry', async () => {
  const prevSecret = process.env.META_APP_SECRET;
  const prevPage = process.env.META_PAGE_ID;
  const origLog = WebhookLog.create;
  const logged = [];
  WebhookLog.create = (doc) => {
    logged.push(doc);
    return Promise.resolve(doc);
  };
  process.env.META_APP_SECRET = 'secret_xyz';
  process.env.META_PAGE_ID = '999999999999';

  try {
    const payload = {
      object: 'page',
      entry: [{ id: '111111111111', changes: [{ field: 'leadgen', value: { leadgen_id: '888888888888' } }] }],
    };
    const raw = Buffer.from(JSON.stringify(payload));
    const sig = 'sha256=' + crypto.createHmac('sha256', 'secret_xyz').update(raw).digest('hex');

    let statusCode = null;
    let bodyOut = null;
    const req = { body: raw, get: (h) => (h.toLowerCase() === 'x-hub-signature-256' ? sig : undefined) };
    const res = {
      status(c) { statusCode = c; return this; },
      json(b) { bodyOut = b; return this; },
    };
    await metaCtrl.receiveWebhook(req, res);
    assert.equal(statusCode, 200);
    assert.equal(bodyOut.imported, 0);
    assert.equal(bodyOut.skippedPages, 1);
    assert.equal(logged.length, 1);
    assert.match(logged[0].errorMessage, /Page ID mismatch/);
  } finally {
    WebhookLog.create = origLog;
    if (prevSecret === undefined) delete process.env.META_APP_SECRET; else process.env.META_APP_SECRET = prevSecret;
    if (prevPage === undefined) delete process.env.META_PAGE_ID; else process.env.META_PAGE_ID = prevPage;
  }
});

test('sales router mounts Meta diagnostics and sync-now endpoints', () => {
  const paths = salesRouter.stack.filter((l) => l.route).map((l) => ({
    path: l.route.path,
    methods: Object.keys(l.route.methods),
  }));
  assert.ok(paths.some((p) => p.path === '/meta-integration/diagnostics' && p.methods.includes('get')));
  assert.ok(paths.some((p) => p.path === '/meta-integration/sync-now' && p.methods.includes('post')));
  assert.ok(Lead && typeof Lead.exists === 'function');
});
