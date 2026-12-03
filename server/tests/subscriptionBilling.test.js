const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {
  isSubscriptionCurrent,
  isPlanModuleAllowed,
  isPlanSuiteAllowed,
} = require('../utils/subscriptionEntitlements');
const { verifyHmacSignature } = require('../utils/razorpay');
const { requestRazorpay } = require('../utils/razorpay');
const subscriptionController = require('../controllers/subscriptionController');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {
  getTenantUploadDirectory,
  getTenantStorageUsageBytes,
  enforceTenantStorageQuota,
} = require('../utils/tenantStorage');

test('Razorpay HMAC verification accepts valid signatures and rejects tampered or malformed signatures', () => {
  const body = Buffer.from('order_123|payment_456');
  const secret = 'test-secret';
  const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

  assert.equal(verifyHmacSignature(body, signature, secret), true);
  assert.equal(verifyHmacSignature(body, `${signature.slice(0, -2)}00`, secret), false);
  assert.equal(verifyHmacSignature(body, 'not-a-signature', secret), false);
  assert.equal(verifyHmacSignature(body, signature, ''), false);
});

test('Razorpay API requests fail explicitly when server credentials are not configured', async () => {
  const previousKeyId = process.env.RAZORPAY_KEY_ID;
  const previousKeySecret = process.env.RAZORPAY_KEY_SECRET;
  delete process.env.RAZORPAY_KEY_ID;
  delete process.env.RAZORPAY_KEY_SECRET;
  try {
    await assert.rejects(requestRazorpay('/orders'), { statusCode: 503 });
  } finally {
    if (previousKeyId === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = previousKeyId;
    if (previousKeySecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = previousKeySecret;
  }
});

test('direct subscription activation is disabled without payment verification', async () => {
  const response = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };

  await subscriptionController.changePlan({}, response);
  assert.equal(response.statusCode, 410);
  assert.equal(response.body.success, false);
});

test('subscription access requires a current trial or active paid billing period', () => {
  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);

  assert.equal(isSubscriptionCurrent({ status: 'trial', trialEndsAt: future }), true);
  assert.equal(isSubscriptionCurrent({ status: 'trial', trialEndsAt: past }), false);
  assert.equal(isSubscriptionCurrent({ status: 'active', currentPeriodEnd: future }), true);
  assert.equal(isSubscriptionCurrent({ status: 'active', currentPeriodEnd: past }), false);
  assert.equal(isSubscriptionCurrent({ status: 'past_due', currentPeriodEnd: future }), false);
  assert.equal(isSubscriptionCurrent({ status: 'active' }), false);
});

test('plan module and industry suite access respect plan entitlements and selected-suite limits', () => {
  const company = {
    industry: 'healthcare',
    subscription: {
      plan: { allowedSuites: ['all'], maxSuites: 3, allowedModules: ['sales', 'finance'] },
      allowedSuites: ['all'],
    },
  };

  assert.equal(isPlanModuleAllowed(company.subscription.plan, 'sales'), true);
  assert.equal(isPlanModuleAllowed(company.subscription.plan, 'marketing'), false);
  assert.equal(isPlanSuiteAllowed(company, 'healthcare'), true);
  assert.equal(isPlanSuiteAllowed(company, 'automotive'), false);

  company.subscription.allowedSuites = ['healthcare', 'automotive'];
  assert.equal(isPlanSuiteAllowed(company, 'automotive'), true);
  company.subscription.allowedSuites = ['healthcare', 'automotive', 'gym', 'retail'];
  assert.equal(isPlanSuiteAllowed(company, 'automotive'), false);
  assert.equal(isPlanSuiteAllowed({ industry: 'healthcare' }, 'healthcare'), false);
});

test('tenant storage quota counts only that workspace and removes an over-limit upload', async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tenant-storage-test-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));

  const companyId = '64b000000000000000000001';
  const directory = getTenantUploadDirectory(companyId, 'documents', root);
  await fs.mkdir(directory, { recursive: true });
  const overLimitPath = path.join(directory, 'too-large.pdf');
  await fs.writeFile(overLimitPath, Buffer.alloc(7));
  const req = {
    user: {
      company: { _id: companyId, subscription: { plan: { limits: { maxStorageGB: 6 / (1024 ** 3) } } } },
    },
    file: { path: overLimitPath },
  };

  await assert.rejects(enforceTenantStorageQuota(req, root), { statusCode: 413 });
  await assert.rejects(fs.stat(overLimitPath), { code: 'ENOENT' });
  assert.equal(await getTenantStorageUsageBytes(companyId, root), 0);

  const acceptedPath = path.join(directory, 'accepted.pdf');
  await fs.writeFile(acceptedPath, Buffer.alloc(5));
  req.file = { path: acceptedPath };
  await enforceTenantStorageQuota(req, root);
  assert.equal(req.file.publicUrl, `/uploads/tenants/${companyId}/documents/accepted.pdf`);
  assert.equal(await getTenantStorageUsageBytes(companyId, root), 5);
  assert.equal(await getTenantStorageUsageBytes('64b000000000000000000002', root), 0);
});
