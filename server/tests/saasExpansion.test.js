const test = require('node:test');
const assert = require('node:assert/strict');

const { protect } = require('../middlewares/auth');
const csCtrl = require('../controllers/customerSuccessController');
const bankCtrl = require('../controllers/finance/bankReconciliationController');
const payableCtrl = require('../controllers/finance/vendorPayableController');
const commCtrl = require('../controllers/commissionController');
const platformCtrl = require('../controllers/platformAdminController');
const inboxToolsCtrl = require('../controllers/sharedInboxToolsController');
const digestJob = require('../jobs/savedReportDigestJob');

test('all 7 SaaS Expansion routers load cleanly', () => {
  const routes = [
    '../routes/customerSuccess',
    '../routes/kb',
    '../routes/bankReconciliation',
    '../routes/vendorPayables',
    '../routes/commissions',
    '../routes/platformAdmin',
    '../routes/sharedInboxTools',
  ];
  for (const rPath of routes) {
    const router = require(rPath);
    assert.equal(typeof router, 'function', `Expected router function for ${rPath}`);
    assert.ok(router.stack.length > 0, `Expected routes inside ${rPath}`);
  }
});

test('public survey and knowledge base endpoints mount BEFORE protect middleware', () => {
  const csRouter = require('../routes/customerSuccess');
  const csProtectIdx = csRouter.stack.findIndex((l) => !l.route && l.handle === protect);
  const csGetIdx = csRouter.stack.findIndex((l) => l.route?.path === '/public/:token');
  const csPostIdx = csRouter.stack.findIndex((l) => l.route?.path === '/public/:token/submit');
  assert.ok(csGetIdx >= 0 && csPostIdx >= 0 && csProtectIdx > csGetIdx && csProtectIdx > csPostIdx);

  const kbRouter = require('../routes/kb');
  const kbProtectIdx = kbRouter.stack.findIndex((l) => !l.route && l.handle === protect);
  const kbListIdx = kbRouter.stack.findIndex((l) => l.route?.path === '/public');
  const kbSlugIdx = kbRouter.stack.findIndex((l) => l.route?.path === '/public/:slug');
  const kbVoteIdx = kbRouter.stack.findIndex((l) => l.route?.path === '/public/:slug/vote');
  assert.ok(kbListIdx >= 0 && kbSlugIdx >= 0 && kbVoteIdx >= 0);
  assert.ok(kbProtectIdx > kbListIdx && kbProtectIdx > kbSlugIdx && kbProtectIdx > kbVoteIdx);
});

test('customer success health score and NPS summary compute accurate values', () => {
  const healthy = csCtrl.computeHealthScore({ overdueInvoices: 0, openTickets: 0, latestSurveyScore: 10, surveyType: 'nps' });
  assert.equal(healthy.risk, 'healthy');
  assert.equal(healthy.score, 100);

  const risky = csCtrl.computeHealthScore({ overdueInvoices: 3, openTickets: 2, latestSurveyScore: 3, surveyType: 'nps' });
  assert.equal(risky.risk, 'at_risk');
  assert.ok(risky.score < 45);

  const summary = csCtrl.computeNpsSummary([
    { status: 'submitted', type: 'nps', score: 10 },
    { status: 'submitted', type: 'nps', score: 9 },
    { status: 'submitted', type: 'nps', score: 8 },
    { status: 'submitted', type: 'nps', score: 4 },
    { status: 'submitted', type: 'csat', score: 5 },
    { status: 'submitted', type: 'csat', score: 4 },
  ]);
  assert.equal(summary.promoters, 2);
  assert.equal(summary.passives, 1);
  assert.equal(summary.detractors, 1);
  assert.equal(summary.npsScore, 25);
  assert.equal(summary.csatAvg, 4.5);
});

test('bank CSV parser handles credits, debits, quoted descriptions, and rupees', () => {
  const csv = `Date,Description,Reference,Credit,Debit\n2026-12-20,"UPI, Payment INV-101",UTR123,"15,000",\n2026-12-21,Office Rent,NEFT999,,₹25000`;
  const rows = bankCtrl.parseStatementCsv(csv);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].direction, 'credit');
  assert.equal(rows[0].amount, 15000);
  assert.equal(rows[1].direction, 'debit');
  assert.equal(rows[1].amount, 25000);
});

test('vendor bill TDS calculator computes net payable accurately', () => {
  const calc = payableCtrl.calculateBillAmounts({ baseAmount: 10000, gstAmount: 1800, tdsRate: 10 });
  assert.equal(calc.tdsAmount, 1000);
  assert.equal(calc.netPayable, 10800);
});

test('commission engine respects minAmount and calculates percent + flat bonus', () => {
  assert.equal(commCtrl.calcCommission(5000, { ratePercent: 10, minAmount: 10000, flatBonus: 500 }), 0);
  assert.equal(commCtrl.calcCommission(20000, { ratePercent: 5, minAmount: 10000, flatBonus: 500 }), 1500);
});

test('feature flag evaluator respects tenant override, global toggle, and plan list', () => {
  const flag = {
    enabledGlobally: false,
    allowedPlans: ['enterprise'],
    tenantOverrides: [{ company: 'tenantA', enabled: true }],
  };
  assert.equal(platformCtrl.evaluateFlagForTenant(flag, 'tenantA', 'starter'), true);
  assert.equal(platformCtrl.evaluateFlagForTenant(flag, 'tenantB', 'enterprise'), true);
  assert.equal(platformCtrl.evaluateFlagForTenant(flag, 'tenantC', 'starter'), false);
});

test('call transcript summarizer detects Hinglish sentiment, budget, and actions', () => {
  const out = inboxToolsCtrl.analyzeCallTranscript(
    'Client interested hai, budget Rs 75,000 hai. Kal demo meeting book karni hai aur WhatsApp par quotation bhejna hai.'
  );
  assert.equal(out.sentiment, 'positive');
  assert.equal(out.detectedBudget, '75,000');
  assert.ok(out.actionItems.some((a) => /quotation/i.test(a)));
  assert.ok(out.actionItems.some((a) => /demo/i.test(a)));
});

test('savedReportDigestJob schedules daily, weekly (Mon), monthly (1st) and escapes HTML', () => {
  assert.equal(typeof digestJob, 'function');
  const mondayFirst = new Date('2026-06-01T08:00:00Z'); // Monday June 1, 2026
  const tuesdaySecond = new Date('2026-06-02T08:00:00Z');
  assert.equal(digestJob.shouldRunToday('daily', tuesdaySecond), true);
  assert.equal(digestJob.shouldRunToday('weekly', mondayFirst), true);
  assert.equal(digestJob.shouldRunToday('weekly', tuesdaySecond), false);
  assert.equal(digestJob.shouldRunToday('monthly', mondayFirst), true);
  assert.equal(digestJob.shouldRunToday('monthly', tuesdaySecond), false);
  assert.equal(digestJob.escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});
