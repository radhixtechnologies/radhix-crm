const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { getEmployeeStatistics } = require('../controllers/employeeStatisticsController');
const { getApplicants } = require('../controllers/hrm/recruitmentController');
const { updateTask } = require('../controllers/taskController');

const id = () => new mongoose.Types.ObjectId();
const user = { _id: id(), role: 'super_admin' };
async function call(handler, { query = {}, params = {}, body = {}, sessionId } = {}) {
  const response = {
    code: 200,
    status(code) { this.code = code; return this; },
    json(value) { this.value = value; return this; },
  };
  await handler({ query, params, body, user, sessionId }, response, error => { throw error; });
  return response;
}

test('invalid job filters do not return unrelated applicants', async () => {
  const response = await call(getApplicants, { query: { jobId: 'invalid' } });
  assert.equal(response.code, 400);
});

// Use only disposable local test databases. Never seed a configured application database.
const uri = process.env.MONGODB_URI || '';
describe('workspace workflows', { skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri) }, () => {
  const inserted = [];
  async function seed(model, fields) {
    const collection = mongoose.model(model).collection;
    const _id = id();
    await collection.insertOne({ ...fields, _id });
    inserted.push([collection, _id]);
    return _id;
  }

  before(async () => { await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 }); });
  after(async () => {
    try {
      for (const [collection, _id] of inserted.reverse()) await collection.deleteOne({ _id });
    } finally {
      await mongoose.disconnect();
    }
  });

  test('team chat uses the signed-in company and deduplicates message retries', async () => {
    const { send, list } = require('../routes/teamChat').handlers;
    const Message = mongoose.model('TeamMessage');
    await Message.init();
    const member = { _id: id(), name: 'Member', company: id(), role: 'employee' };
    const outsider = { ...member, _id: id(), company: id() };
    const body = { text: 'Test only', nonce: require('node:crypto').randomUUID(), company: outsider.company };
    const run = async (fn, actor, payload = body) => {
      const res = { status(code) { this.code = code; return this; }, json(data) { this.data = data; } };
      await fn({ user: actor, body: payload }, res);
      return res;
    };
    try {
      await run(send, member);
      await run(send, member);
      assert.equal((await run(list, member)).data.data.length, 1);
      assert.equal((await run(list, outsider)).data.data.length, 0);
      assert.equal((await run(send, member, { ...body, text: '  ' })).code, 400);
      assert.equal((await run(send, member, { ...body, text: 'changed' })).code, 409);
    } finally { await Message.deleteMany({ author: member._id }); }
  });

  test('department and invoice reports isolate tenants and exclude drafts', async () => {
    const { getInvoiceReport, getTeamReport } = require('../controllers/reportsController');
    require('../models/Invoice');
    require('../models/Attendance');
    const company = id();
    const finance = { ...user, company, role: 'finance_manager' };
    const hr = { ...user, company, role: 'hrm_admin' };
    const query = { startDate: '2032-03-01', endDate: '2032-03-01' };
    const date = new Date(query.startDate);
    const collect = async (fn, actor) => {
      const response = { json(body) { this.body = body; }, status(code) { this.code = code; return this; } };
      await fn({ user: actor, query }, response);
      assert.ok(response.body.success, response.body.message);
      return response.body.data;
    };
    for (const tenant of [company, id()]) {
      const employee = await seed('Employee', { company: tenant, employeeId: String(id()), user: id(), department: 'Design' });
      await seed('Task', { assignedTo: employee, createdAt: date, status: 'completed' });
      await seed('Attendance', { employee, date, hoursWorked: 5 });
      for (const status of ['draft', 'partially-paid']) await seed('Invoice', {
        invoiceNumber: String(id()), company: tenant, issueDate: date, total: 120, amountPaid: 40, status,
      });
    }
    const teams = await collect(getTeamReport, hr);
    assert.deepEqual(teams, [{ name: 'Design', hours: 5, records: 1, assigned: 1, completed: 1 }]);
    const balances = await collect(getInvoiceReport, finance);
    assert.equal(balances.length, 1);
    assert.equal(balances[0].outstanding, 80);
  });

  test('report dates use IST boundaries and split won revenue by currency', async () => {
    const { getSalesPerformanceReport } = require('../controllers/reportsController');
    const query = { startDate: '2032-03-01', endDate: '2032-03-01' };
    for (const [currency, date] of [['USD','2032-02-29T18:30Z'], ['INR','2032-03-01T18:29Z'], ['USD','2032-03-01T18:30Z']]) {
      await seed('Deal', { currency, closedDate: new Date(date), status: 'won', value: 42, assignedTo: user._id });
    }
    const report = await call(getSalesPerformanceReport, { query });
    assert.equal(report.code, 200);
    const res = { set() {}, attachment() {}, send(bytes) { this.bytes = bytes; }, status() { return this; }, json(body) { throw new Error(body.message); } };
    await getSalesPerformanceReport({ user, query: { ...query, format: 'xlsx', currency: 'INR', columns: 'revenue' } }, res);
    const book = new (require('exceljs').Workbook)();
    await book.xlsx.load(res.bytes);
    const sheet = book.worksheets[0];
    assert.equal(sheet.rowCount, 3);
    assert.equal(sheet.getCell('B3').value, 'INR');
    assert.equal(sheet.getCell('C3').value, 42);
    assert.equal(sheet.getCell('D3').value, null);
    assert.deepEqual(report.value.data.map(row => row.currency + row.revenue).sort(), ['INR42','USD42']);
    assert.equal((await call(getSalesPerformanceReport, { query: { startDate: '2032-02-31' } })).code, 400);
  });

  test('payroll reads never create payments, employee lists stay personal and paid slips survive regeneration', async () => {
    const { getSalarySlips, getAllSalarySlips, createSalarySlip } = require('../controllers/payrollController');
    const { generatePayroll } = require('../controllers/finance/payrollController');
    const Payroll = mongoose.model('Payroll');
    await Payroll.init();
    const employee = await seed('Employee', { user: user._id, salary: 120000, employeeId: 'PAY-' + id() });
    const other = await seed('Employee', { user: id(), employeeId: 'PAY-' + id() });
    assert.deepEqual((await call(getSalarySlips)).value.data, []);
    assert.equal(await Payroll.countDocuments({ employee }), 0);
    const period = { employee, month: 5, year: 2026 };
    const paid = await seed('Payroll', { ...period, netSalary: 777, status: 'paid' });
    await seed('Payroll', { ...period, employee: other, status: 'processed' });
    const own = await call(getSalarySlips, { query: { year: '2026', month: '5', search: 'May' } });
    assert.equal(own.value.data.length, 1);
    assert.equal(String(own.value.data[0]._id), String(paid));
    assert.equal((await call(getSalarySlips, { query: { month: '4' } })).value.data.length, 0);
    assert.equal((await call(getAllSalarySlips, { query: { employeeId: String(other) } })).value.data.length, 1);
    assert.equal((await call(createSalarySlip, { body: period })).code, 409);
    assert.equal((await call(generatePayroll, { body: period })).code, 409);
    assert.equal((await Payroll.findById(paid)).netSalary, 777);
    assert.equal((await call(createSalarySlip, { body: { ...period, month: 13 } })).code, 400);
  });

  test('offline board changes reject stale versions, wrong sessions and repeated side effects', async () => {
    const { changeStatus } = require('../controllers/sales/leadController');
    const updatedAt = new Date('2026-11-01');
    const lead = await seed('Lead', { status: 'new', name: 'Queue test', updatedAt });
    const sessionId = id();
    const move = extra => call(changeStatus, { sessionId, params: { id: String(lead) },
      body: { previousStatus: 'new', status: 'qualified', expectedUpdate: updatedAt.toISOString(), expectedSession: String(sessionId), ...extra } });
    assert.equal((await move({ expectedSession: String(id()) })).code, 403);
    assert.equal((await move({ expectedUpdate: 'invalid' })).code, 400);
    assert.equal((await move({ expectedUpdate: '2026-10-01' })).code, 409);
    assert.equal((await move()).code, 200);
    assert.equal((await move()).value.alreadyApplied, true);
    assert.equal((await mongoose.model('Lead').findById(lead).lean()).notes.length, 1);
  });

  test('board moves record one note and stale updates cannot replace a newer stage', async () => {
    const { changeStatus } = require('../controllers/sales/leadController');
    const lead = await seed('Lead', { status: 'new', name: 'Board test' });
    const move = status => call(changeStatus, { params: { id: lead.toString() }, body: { previousStatus: 'new', status } });
    assert.equal((await move('invalid')).code, 400);
    assert.equal((await move('qualified')).code, 200);
    assert.equal((await move('lost')).code, 409);
    const saved = await mongoose.model('Lead').findById(lead).lean();
    assert.equal(saved.status, 'qualified');
    assert.equal(saved.notes.length, 1);
    assert.equal(saved.notes[0].statusSnapshot, 'qualified');
  });

  test('job interviews and offers are paged, scoped and exclude compensation', async () => {
    const jobId = id();
    const application = await seed('JobApplication', { jobPosting: jobId, applicantName: 'Test applicant' });
    const other = await seed('JobApplication', { jobPosting: id(), applicantName: 'Unrelated applicant' });
    for (const candidate of [application, other]) {
      await seed('Interview', { application: candidate, scheduledDate: new Date(), status: 'scheduled' });
      await seed('OfferLetter', { application: candidate, jobPosting: jobId, salaryDetails: { monthlyGross: 123 } });
    }
    for (const jobView of ['interviews', 'offers']) {
      const { value } = await call(getApplicants, { query: { jobId: String(jobId), jobView, limit: 1 } });
      assert.equal(value.success, true, value.message);
      assert.equal(value.total, 1);
      assert.equal(value.data[0].application.applicantName, 'Test applicant');
      assert.equal(value.data[0].salaryDetails, undefined);
    }
  });

  test('attendance totals use real daily records and department filters', async () => {
    const department = 'test-' + id();
    const employee = await seed('Employee', { department, employeeId: String(id()), user: id(), status: 'active', joiningDate: new Date() });
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    await seed('Attendance', { employee, date, status: 'late', checkIn: new Date(), checkOut: null });
    await seed('Leave', { employee, status: 'pending', startDate: date, days: 1 });
    const { value } = await call(getEmployeeStatistics, { query: { department } });
    assert.equal(value.data.attendance.today.late, 1);
    assert.equal(value.data.attendance.today.open, 1);
    assert.equal(value.data.overview.pendingRequests, 1);
  });

  test('draft edits preserve assignee and approval metadata', async () => {
    const task = await seed('Task', { title: 'Original', assignedTo: id(), assignedBy: user._id, createdBy: user._id, status: 'created' });
    const params = { id: String(task) };
    for (const body of [{ approvedBy: user._id }, { status: 'approved_by_admin' }, { assignedTo: id() }]) {
      await assert.rejects(call(updateTask, { params, body }), /Unsupported|approval workflow/);
    }
    const { value } = await call(updateTask, { params, body: { title: 'Edited', priority: 'high' } });
    assert.equal(value.data.title, 'Edited');
    assert.equal(value.data.status, 'created');
  });

  test('offer drafts use candidate records and only a delivered offer can be answered once', async t => {
    const offers = require('../controllers/hrm/offerLetterController');
    const mail = require('../utils/emailService');
    let token;
    const deliver = t.mock.method(mail, 'sendOfferEmail', async () => { throw new Error('offline'); });
    const jobPosting = await seed('JobPosting', { title: 'Analyst', type: 'full-time' });
    const application = await seed('JobApplication', {
      jobPosting, applicantName: 'Test applicant', email: 'demo@example.invalid',
    });
    const body = {
      applicationId: String(application), candidateName: 'Ignored',
      joiningDate: new Date(Date.now() + 86400000 * 30),
      validUntil: new Date(Date.now() + 86400000),
      salaryDetails: { annualCTC: 100 },
    };
    const draft = (await call(offers.createOffer, { body })).value.data;
    inserted.push([mongoose.model('OfferLetter').collection, draft._id]);
    const params = { id: String(draft._id) };
    assert.equal(draft.candidateName, 'Test applicant');
    assert.equal(draft.status, 'draft');
    await assert.rejects(call(offers.sendOffer, { params }), /approved/);
    await call(offers.submitForApproval, { params });
    await call(offers.decideOffer, { params, body: { decision: 'approve' } });
    await assert.rejects(call(offers.sendOffer, { params }), /delivery failed/);
    deliver.mock.mockImplementation(async (_, link) => { token = link; });
    await call(offers.sendOffer, { params });
    assert.ok(token);
    const response = { params: { token }, body: { action: 'accept' } };
    const preview = (await call(offers.getPublicOffer, response)).value.data;
    assert.equal(preview.candidateName, 'Test applicant');
    assert.equal(preview.createdBy, undefined);
    assert.equal((await call(offers.respondToOffer, response)).value.data.status, 'accepted');
    await assert.rejects(call(offers.respondToOffer, response), /already answered/);
    assert.equal(deliver.mock.callCount(), 2);
  });

  test('workflow builder applies stage and score rules and fires high-score actions once', async () => {
    const { executeWorkflowEngine } = require('../controllers/workflowController');
    const company = id();
    const rule = { company, isActive: true, name: 'Conditional', executionCount: 0 };
    const base = { tenantCompany: company, name: 'Sample', assignedTo: id(), createdBy: id(),
      status: 'qualified', qualificationScore: 50, leadTemperature: 'warm', value: 200 };
    const lead = await seed('Lead', base);
    await seed('WorkflowRule', { ...rule, triggerEvent: 'lead_status_changed', actionType: 'set_lead_temperature',
      actionConfig: { minValue: 100, stage: 'qualified', minScore: 50, targetTemperature: 'hot' } });
    await seed('WorkflowRule', { ...rule, triggerEvent: 'lead_score_high', actionType: 'auto_schedule_followup',
      actionConfig: { followUpHours: 8 } });
    const tasks = mongoose.model('FollowUp').collection;
    try {
      const run = extra => executeWorkflowEngine('lead_status_changed', { ...base, _id: lead, ...extra });
      await run({ status: 'contacted' });
      await run({ qualificationScore: 25 });
      assert.equal(await tasks.countDocuments({ relatedId: lead }), 0);
      await run({});
      assert.equal(await tasks.countDocuments({ relatedId: lead }), 1);
      assert.equal((await mongoose.model('Lead').findById(lead)).qualificationScore, 75);
    } finally { await tasks.deleteMany({ relatedId: lead }); }
  });

  test('automation respects manual schedules, syncs time and temperature and tolerates retries', async () => {
    const { executeWorkflowEngine } = require('../controllers/workflowController');
    const company = id();
    const base = { tenantCompany: company, assignedTo: id(), createdBy: id(), status: 'new', value: 90000, name: 'Demo' };
    const rule = { company, isActive: true, name: 'Test', triggerEvent: 'lead_created', executionCount: 0 };
    await seed('WorkflowRule', { ...rule, actionType: 'auto_schedule_followup', actionConfig: { followUpHours: 4 } });
    await seed('WorkflowRule', { ...rule, actionType: 'set_lead_temperature', actionConfig: { targetTemperature: 'hot' } });
    const manual = await seed('Lead', { ...base, followUpDate: new Date('2027-01-01') });
    const auto = await seed('Lead', base);
    const run = _id => executeWorkflowEngine('lead_created', { ...base, _id });
    const tasks = mongoose.model('FollowUp').collection;
    try {
      await run(manual);
      assert.equal(await tasks.countDocuments({ relatedId: manual }), 0);
      await Promise.all([run(auto), run(auto)]);
      await run(auto);
      const docs = await tasks.find({ relatedId: auto }).toArray();
      assert.equal(docs.length, 1);
      const lead = await mongoose.model('Lead').findById(auto);
      assert.equal(lead.qualificationScore, 75);
      assert.equal(lead.followUpDate.getTime(), docs[0].scheduledDate.getTime());
      assert.equal(lead.followUpTime, docs[0].scheduledTime);
      assert.match(lead.followUpTime, /^[0-2][0-9]:[0-5][0-9]$/);
    } finally {
      await tasks.deleteMany({ relatedId: { $in: [manual, auto] } });
    }
  });

  test('sales planning respects ownership, IST day boundaries and currency', async () => {
    const { buildPlan } = require('../controllers/sales/plannerController');
    const company = id();
    const rep = { _id: id(), role: 'sales_employee', company, employeeId: id() };
    const base = { tenantCompany: company, createdBy: rep._id };
    const deal = { ...base, stage: 'proposal', status: 'open', value: 100, currency: 'INR', probability: 25 };
    for (const row of [
      { expectedCloseDate: new Date('2026-06-01') },
      { expectedCloseDate: new Date('2026-06-07'), currency: 'USD', probability: 80 },
      { expectedCloseDate: new Date('2026-06-08') },
      { expectedCloseDate: new Date('2026-05-31') },
      { expectedCloseDate: null },
      { status: 'lost' }, { stage: 'closed-won' }, { isDeleted: true },
      { createdBy: id() },
    ]) await seed('Deal', { ...deal, ...row });
    for (let n = 0; n < 10; n++) {
      await seed('Lead', { ...base, source: 'website', status: n < 8 ? 'converted' : 'lost' });
    }
    const lead = { ...base, source: 'website', status: 'new', qualificationScore: 100 };
    await seed('Lead', { ...lead, name: 'Call first', followUpDate: new Date('2026-05-31') });
    await seed('Lead', { ...lead, name: 'Today', source: 'other', followUpDate: new Date('2026-06-01') });
    await seed('Lead', { ...lead, name: 'Private', createdBy: id() });
    await seed('Lead', { ...lead, name: 'Deleted', isDeleted: true });
    const plan = await buildPlan(rep, 7, new Date('2026-05-31T19:00:00Z'));
    assert.equal(plan.start, '2026-06-01');
    assert.deepEqual(plan.forecast.map(r => [r._id, r.gross, r.weighted]), [['INR', 100, 25], ['USD', 100, 80]]);
    assert.equal(plan.insights.workload.active, 2);
    assert.equal(plan.insights.workload.overdue, 1);
    assert.equal(plan.insights.workload.today, 1);
    assert.equal(plan.leads[0].estimate, null);
    for (let n = 0; n < 20; n++) await seed('Lead', { ...base, source: 'referral', status: 'lost' });
    const trained = await buildPlan(rep, 7, new Date('2026-05-31T19:00:00Z'));
    assert.equal(trained.insights.count, 30);
    assert.equal(trained.insights.sources[0].source, 'website');
    assert.equal(trained.leads[0].estimate, 54);
    assert.equal(trained.leads[0].score, 93);
    assert.equal(plan.overdue, 1);
    assert.equal(plan.undated, 1);
    assert.deepEqual(plan.leads.map(r => [r.name, r.score]), [['Call first', 97], ['Today', 90]]);
  });
});
