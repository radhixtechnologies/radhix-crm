const test = require('node:test');
const assert = require('node:assert/strict');
const { shouldTriggerKbBot, matchKbArticle, formatKbReply } = require('../utils/kbBot');
const {
  sha256Normalized,
  normalizePhoneE164Digits,
  buildMetaCapiPayload,
  buildGoogleAdsPayload,
  dispatchConversionEvent,
} = require('../utils/conversionApi');
const {
  isSafeTrackingRedirectUrl,
  buildEmailTrackingPixel,
  injectEmailTracking,
  evaluateQuoteDiscountGuard,
  detectDealRisks,
  computeResellerSummary,
  renderEmailBlocksToHtml,
} = require('../utils/launchIntel');

test('KB bot triggers on /kb or questions and matches published articles by tags/title', () => {
  assert.equal(shouldTriggerKbBot('/kb refund policy'), true);
  assert.equal(shouldTriggerKbBot('What is the GST invoice timing?'), true);
  assert.equal(shouldTriggerKbBot('ok thanks'), false);

  const articles = [
    { _id: '1', title: 'Hidden Draft Pricing', tags: ['pricing'], summary: 'secret', isPublished: false },
    { _id: '2', title: 'Refund & Cancellation Policy', tags: ['refund', 'billing'], summary: 'Full refund within 7 days.', isPublished: true },
    { _id: '3', title: 'Support Working Hours', tags: ['support', 'timing'], summary: 'Mon-Sat 10 AM to 7 PM IST.', isPublished: true },
  ];

  const match = matchKbArticle('/kb refund billing', articles);
  assert.ok(match);
  assert.equal(match.article._id, '2');
  assert.match(formatKbReply(match.article), /Refund & Cancellation Policy/);
  assert.equal(matchKbArticle('random unrelated word', articles), null);
});

test('Email tracking pixel, URL safety guard, link rewriting, and block HTML escaping', () => {
  const pixel = buildEmailTrackingPixel();
  assert.ok(Buffer.isBuffer(pixel) && pixel.length > 10);

  assert.equal(isSafeTrackingRedirectUrl('https://crm.radhix.com/pricing'), true);
  assert.equal(isSafeTrackingRedirectUrl('http://example.com'), true);
  assert.equal(isSafeTrackingRedirectUrl('javascript:alert(1)'), false);
  assert.equal(isSafeTrackingRedirectUrl('data:text/html,<script>alert(1)</script>'), false);

  const tracked = injectEmailTracking({
    html: '<a href="https://crm.radhix.com/pricing">See Plans</a>',
    emailId: 'abc123',
    baseUrl: 'https://crm.radhix.com',
    recipientKey: 'u1',
  });
  assert.match(tracked, /\/api\/marketing\/track\/click\/abc123/);
  assert.match(tracked, /\/api\/marketing\/track\/open\/abc123/);

  const html = renderEmailBlocksToHtml([
    { type: 'heading', text: 'Hello <World>' },
    { type: 'button', label: 'Unsafe', url: 'javascript:alert(1)' },
    { type: 'button', label: 'Demo', url: 'https://crm.radhix.com/book-demo' },
  ]);
  assert.match(html, /Hello &lt;World&gt;/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /book-demo/);
});

test('Discount approval guard flags items exceeding PriceBookItem maxDiscountPercent', () => {
  const result = evaluateQuoteDiscountGuard({
    items: [
      { sku: 'CRM-PRO', name: 'Pro Plan', discountPercent: 22 },
      { sku: 'CRM-STD', name: 'Standard Plan', discountPercent: 5 },
    ],
    priceBookItems: [
      { sku: 'CRM-PRO', name: 'Pro Plan', maxDiscountPercent: 15 },
      { sku: 'CRM-STD', name: 'Standard Plan', maxDiscountPercent: 10 },
    ],
  });
  assert.equal(result.requiresApproval, true);
  assert.equal(result.violations.length, 1);
  assert.equal(result.violations[0].itemName, 'Pro Plan');
  assert.equal(result.violations[0].excessPercent, 7);
});

test('AI deal risk detector identifies stuck deals (14+ days) and churn-risk clients', () => {
  const now = new Date('2026-12-28T00:00:00Z');
  const report = detectDealRisks({
    now,
    stuckDays: 14,
    deals: [
      { _id: 'd1', title: 'Stuck Big Deal', stage: 'negotiation', status: 'open', value: 120000, updatedAt: '2026-11-20T00:00:00Z' },
      { _id: 'd2', title: 'Fresh Deal', stage: 'proposal', status: 'open', value: 30000, updatedAt: '2026-12-25T00:00:00Z' },
      { _id: 'd3', title: 'Closed Won', stage: 'closed-won', status: 'won', value: 90000, updatedAt: '2026-10-01T00:00:00Z' },
    ],
    invoices: [
      { client: { _id: 'c1', name: 'Acme Pvt Ltd' }, status: 'overdue', balanceDue: 45000, dueDate: '2026-12-01T00:00:00Z' },
    ],
    tickets: [
      { client: 'c1', status: 'open' },
      { client: 'c1', status: 'resolved' },
    ],
  });
  assert.equal(report.summary.stuckCount, 1);
  assert.equal(report.summary.stuckValue, 120000);
  assert.equal(report.stuckDeals[0].riskLevel, 'high');
  assert.equal(report.summary.churnRiskCount, 1);
  assert.equal(report.churnRisks[0].openTickets, 1);
});

test('Reseller summary computes seat availability and active MRR margin commission', () => {
  const summary = computeResellerSummary({
    seatPool: 30,
    marginPercent: 25,
    subTenants: [
      { seatsAllocated: 8, monthlyBilling: 10000, status: 'active' },
      { seatsAllocated: 4, monthlyBilling: 5000, status: 'trial' },
      { seatsAllocated: 5, monthlyBilling: 8000, status: 'suspended' },
    ],
  });
  assert.equal(summary.usedSeats, 17);
  assert.equal(summary.availableSeats, 13);
  assert.equal(summary.grossMrr, 15000);
  assert.equal(summary.commissionMonthly, 3750);
});

test('Meta CAPI and Google Ads offline conversion payloads hash PII and skip when unconfigured', async () => {
  assert.equal(normalizePhoneE164Digits('9876543210'), '919876543210');
  const meta = buildMetaCapiPayload({ email: ' User@Example.com ', phone: '9876543210', value: 4999, eventTime: 1700000000 });
  assert.equal(meta.data[0].user_data.em[0], sha256Normalized('user@example.com'));
  assert.equal(meta.data[0].custom_data.currency, 'INR');

  const gads = buildGoogleAdsPayload({ email: 'User@Example.com', phone: '9876543210', gclid: 'g_123', value: 4999 });
  assert.equal(gads.gclid, 'g_123');
  assert.equal(gads.userIdentifiers.length, 2);

  const res = await dispatchConversionEvent({
    email: 'a@b.com',
    phone: '9876543210',
    value: 1000,
    metaPixelId: '',
    metaAccessToken: '',
    googleWebhookUrl: '',
  });
  assert.deepEqual(res, { meta: 'skipped', google: 'skipped' });
});

test('Launch suite routes enforce auth and public tracking route is accessible without protect middleware', () => {
  const launchRouter = require('../routes/launchSuite');
  const publicTrackRouter = require('../routes/emailTrackingPublic');
  const { protect } = require('../middlewares/auth');

  assert.ok(launchRouter.stack.some((layer) => layer.handle === protect));
  assert.equal(publicTrackRouter.stack.some((layer) => layer.handle === protect), false);
});
