const test = require('node:test');
const assert = require('node:assert/strict');
const Quotation = require('../models/Quotation');
const PurchaseOrder = require('../models/PurchaseOrder');
const RfqRequest = require('../models/RfqRequest');
const { computeVendorRfqTotal } = require('../controllers/vendorPortalController');
const { protect } = require('../middlewares/auth');

test('Hinglish voice parser extracts date, time, budget, outcome & temperature', async () => {
  const { parseHinglishRemark } = await import('../../client/src/utils/voiceRemarkParser.js');
  const now = new Date('2026-12-28T10:00:00+05:30');

  const p1 = parseHinglishRemark('Kal subah 11 baje demo call karna hai, budget 50k hai interested lag rahe', now);
  assert.equal(p1.nextFollowUpDate, '2026-12-29');
  assert.equal(p1.nextFollowUpTime, '11:00');
  assert.equal(p1.budget, 50000);
  assert.equal(p1.outcome, 'meeting');
  assert.equal(p1.temperature, 'warm');

  const p2 = parseHinglishRemark('Parso shaam 5 baje payment confirm hoga urgent 2.5 lakh', now);
  assert.equal(p2.nextFollowUpDate, '2026-12-30');
  assert.equal(p2.nextFollowUpTime, '17:00');
  assert.equal(p2.budget, 250000);
  assert.equal(p2.temperature, 'hot');

  const p3 = parseHinglishRemark('Not interested, mana kar diya', now);
  assert.equal(p3.outcome, 'not_interested');
  assert.equal(p3.temperature, 'cold');
});

test('Quotation, PurchaseOrder & RfqRequest schemas carry revision, engagement & vendor portal fields', () => {
  assert.ok(Quotation.schema.path('version'));
  assert.ok(Quotation.schema.path('revisions'));
  assert.ok(Quotation.schema.path('viewCount'));
  assert.ok(Quotation.schema.path('totalViewSeconds'));
  assert.ok(PurchaseOrder.schema.path('publicToken'));
  assert.ok(PurchaseOrder.schema.path('vendorStatus'));
  assert.ok(RfqRequest.schema.path('publicToken'));
});

test('Vendor RFQ total computation handles GST accurately', () => {
  assert.equal(computeVendorRfqTotal({ quantity: 10, unitPrice: 500, taxRate: 18 }), 5900);
  assert.equal(computeVendorRfqTotal({ quantity: 3, unitPrice: 1000, taxRate: 0 }), 3000);
});

test('Vendor portal authenticated vs public routers enforce proper middleware boundaries', () => {
  const privRouter = require('../routes/vendorPortal');
  const pubRouter = require('../routes/publicVendorPortal');
  const pubQuoteRouter = require('../routes/publicQuotation');

  assert.ok(privRouter.stack.some((l) => l.handle === protect));
  assert.equal(pubRouter.stack.some((l) => l.handle === protect), false);
  assert.ok(pubQuoteRouter.stack.some((l) => l.route?.path === '/:token/engagement'));
});
