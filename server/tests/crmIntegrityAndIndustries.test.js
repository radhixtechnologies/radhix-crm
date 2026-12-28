const fs = require('node:fs');
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

const { protect, checkModuleAccess, requireIndustrySuite } = require('../middlewares/auth');
const { applyTenantScope, invalidateTenantCache, getTenantCompanyId, resolveCreatorCompanyId, resolveCompanyPlan } = require('../utils/tenantHelper');
const brandingController = require('../controllers/brandingController');
const { recordLeadRemarkAndFollowUp, getIstTimestampRange } = require('../utils/followUpSync');
const dailyActivityController = require('../controllers/sales/dailyActivityController');
const migrateTenantOwnershipBackfill = require('../utils/tenantBackfillMigration');
const Company = require('../models/Company');
const followupController = require('../controllers/sales/followupController');
const { generatePayrollPDF } = require('../utils/pdfGenerator');

const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const Deal = require('../models/Deal');
const DealActivity = require('../models/DealActivity');
const Invoice = require('../models/Invoice');
const Notification = require('../models/Notification');
const Leave = require('../models/Leave');
const JobPosting = require('../models/JobPosting');
const JobApplication = require('../models/JobApplication');
const OfferLetter = require('../models/OfferLetter');
const Employee = require('../models/Employee');
const SalaryStructure = require('../models/SalaryStructure');
const OnboardingTask = require('../models/OnboardingTask');
const Payroll = require('../models/Payroll');
const PerformanceReview = require('../models/PerformanceReview');
const Lead = require('../models/Lead');
const Client = require('../models/Client');
const Activity = require('../models/Activity');
const FollowUp = require('../models/FollowUp');
const Proposal = require('../models/Proposal');
const Quotation = require('../models/Quotation');
const Payment = require('../models/Payment');
const Expense = require('../models/Expense');
const Contact = require('../models/Contact');
const Project = require('../models/Project');
const AiCallLog = require('../models/AiCallLog');
const WhatsAppMessage = require('../models/WhatsAppMessage');
const RealEstateSiteVisit = require('../models/RealEstateSiteVisit');
const RealEstateProperty = require('../models/RealEstateProperty');
const Attendance = require('../models/Attendance');
const Task = require('../models/Task');
const LeaveBalance = require('../models/LeaveBalance');
const Timesheet = require('../models/Timesheet');
const Goal = require('../models/Goal');
const Counter = require('../models/Counter');
const DailyUpdate = require('../models/DailyUpdate');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Announcement = require('../models/Announcement');
const Segment = require('../models/Segment');
const Policy = require('../models/Policy');

const dealController = require('../controllers/dealController');
const salesDealController = require('../controllers/sales/dealController');
const pipelineStageController = require('../controllers/pipelineStageController');
const reportController = require('../controllers/finance/reportController');
const dashboardController = require('../controllers/dashboardController');
const superAdminCashflowController = require('../controllers/superAdminCashflowController');
const recruitmentController = require('../controllers/hrm/recruitmentController');
const performanceController = require('../controllers/performanceController');
const payrollController = require('../controllers/payrollController');
const salesDashboardController = require('../controllers/sales/dashboardController');
const salesClientController = require('../controllers/sales/clientController');
const contactController = require('../controllers/contactController');
const quotationController = require('../controllers/sales/quotationController');
const proposalController = require('../controllers/sales/proposalController');
const leadImportController = require('../controllers/sales/leadImportController');
const searchController = require('../controllers/searchController');
const reportsController = require('../controllers/reportsController');
const leadRoutingController = require('../controllers/sales/leadRoutingController');
const aiCallingController = require('../controllers/sales/aiCallingController');
const whatsappInboxController = require('../controllers/whatsappInboxController');
const realEstateController = require('../controllers/realEstateController');
const employeeDashboardController = require('../controllers/employeeDashboardController');
const timesheetController = require('../controllers/timesheetController');
const attendanceService = require('../services/attendanceService');
const leadController = require('../controllers/sales/leadController');
const dailyUpdateController = require('../controllers/dailyUpdateController');
const taskController = require('../controllers/taskController');
const segmentController = require('../controllers/segmentController');
const policyController = require('../controllers/hrm/policyController');
const onboardingController = require('../controllers/hrm/onboardingController');
const activityController = require('../controllers/activityController');

const createMockRes = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const stubMethods = (stubs) => {
  const originals = [];
  for (const [obj, key, impl] of stubs) {
    originals.push([obj, key, obj[key]]);
    obj[key] = impl;
  }
  return () => {
    for (const [obj, key, orig] of originals.reverse()) {
      obj[key] = orig;
    }
  };
};

const makeChain = (value) => {
  const chain = {
    select: () => chain,
    populate: () => chain,
    sort: () => chain,
    limit: () => chain,
    skip: () => chain,
    distinct: async () => (Array.isArray(value) ? value : []),
    exec: async () => value,
    lean: async () => value,
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return chain;
};

describe('CRM & All 11 Industry Suites Integrity Tests (Offline)', () => {
  const companyA = new mongoose.Types.ObjectId();
  const companyB = new mongoose.Types.ObjectId();
  const adminUser = {
    _id: new mongoose.Types.ObjectId(),
    role: { slug: 'admin' },
    company: {
      _id: companyA,
      industry: 'all',
      subscription: {
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 86400000),
        plan: { allowedSuites: ['all'], maxSuites: 11 },
        allowedSuites: ['all'],
      },
    },
  };
  const superAdminUser = {
    _id: new mongoose.Types.ObjectId(),
    role: { slug: 'super_admin' },
  };

  test('1. All 11 industry routers mount protect, checkModuleAccess, and requireIndustrySuite', () => {
    const industryRouterFiles = [
      'automotive',
      'construction',
      'gym',
      'healthcare',
      'institute',
      'manufacturing',
      'realEstate',
      'restaurant',
      'retail',
      'salon',
      'travel',
    ];

    for (const name of industryRouterFiles) {
      const router = require(`../routes/${name}`);
      const middlewareHandles = router.stack.filter((layer) => !layer.route).map((layer) => layer.handle);
      assert.ok(middlewareHandles.includes(protect), `${name} router should use protect middleware`);
      assert.ok(
        middlewareHandles.some((fn) => typeof fn === 'function' && fn.length === 3),
        `${name} router must register (req,res,next) middleware handlers`
      );
      assert.ok(
        middlewareHandles.length >= 3,
        `${name} router must include protect, checkModuleAccess, and requireIndustrySuite`
      );
    }
  });

  test('2. All 11 industry controllers & retention/automation modules require cleanly', () => {
    const modules = [
      '../controllers/automotiveController',
      '../controllers/constructionController',
      '../controllers/gymController',
      '../controllers/healthcareController',
      '../controllers/manufacturingController',
      '../controllers/realEstateController',
      '../controllers/restaurantController',
      '../controllers/retailController',
      '../controllers/salonController',
      '../controllers/travelController',
      '../controllers/institute/courseController',
      '../controllers/institute/batchController',
      '../controllers/institute/followupController',
      '../controllers/institute/studentController',
      '../controllers/institute/feeController',
      '../controllers/institute/attendanceController',
      '../controllers/institute/reportController',
      '../controllers/industryAutomationController',
      '../jobs/industryRetentionReminders',
    ];

    for (const modPath of modules) {
      const loaded = require(modPath);
      assert.ok(loaded && (typeof loaded === 'object' || typeof loaded === 'function'), `${modPath} should export handlers or function`);
    }
  });

  test('3. requireIndustrySuite enforces workspace plan suites while allowing super_admin and matching suites', async (t) => {
    const app = express();
    let currentUser = null;
    app.use((req, _res, next) => {
      req.user = currentUser;
      next();
    });
    app.get('/auto/summary', requireIndustrySuite('automotive'), (_req, res) => res.json({ success: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    t.after(() => server.close());
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    // Mismatched tenant suite -> 403
    currentUser = {
      role: 'admin',
      company: {
        industry: 'healthcare',
        subscription: {
          status: 'active',
          currentPeriodEnd: new Date(Date.now() + 86400000),
          plan: { allowedSuites: ['all'], maxSuites: 1 },
          allowedSuites: ['healthcare'],
        },
      },
    };
    const deniedRes = await fetch(`${baseUrl}/auto/summary`);
    assert.equal(deniedRes.status, 403);

    // Matching suite in subscription -> 200
    currentUser = {
      role: 'admin',
      company: {
        industry: 'healthcare',
        subscription: {
          status: 'active',
          currentPeriodEnd: new Date(Date.now() + 86400000),
          plan: { allowedSuites: ['all'], maxSuites: 2 },
          allowedSuites: ['healthcare', 'automotive'],
        },
      },
    };
    const allowedRes = await fetch(`${baseUrl}/auto/summary`);
    assert.equal(allowedRes.status, 200);

    // super_admin bypasses suite restriction -> 200
    currentUser = {
      role: { slug: 'super_admin' },
      company: { industry: 'healthcare', subscription: { allowedSuites: ['healthcare'] } },
    };
    const superRes = await fetch(`${baseUrl}/auto/summary`);
    assert.equal(superRes.status, 200);

    // Missing workspace cannot bypass suite entitlements
    currentUser = { role: 'admin' };
    const noCompanyRes = await fetch(`${baseUrl}/auto/summary`);
    assert.equal(noCompanyRes.status, 403);

    // Expired subscriptions cannot access industry suites
    currentUser = {
      role: 'admin',
      company: {
        industry: 'automotive',
        subscription: {
          status: 'active',
          currentPeriodEnd: new Date(Date.now() - 86400000),
          plan: { allowedSuites: ['all'], maxSuites: 1 },
          allowedSuites: ['automotive'],
        },
      },
    };
    const expiredRes = await fetch(`${baseUrl}/auto/summary`);
    assert.equal(expiredRes.status, 403);
  });

  test('module access requires an active workspace subscription and a plan module entitlement', async (t) => {
    const app = express();
    let currentUser = null;
    app.use((req, _res, next) => {
      req.user = currentUser;
      next();
    });
    app.get('/sales', checkModuleAccess('sales'), (_req, res) => res.json({ success: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    t.after(() => server.close());
    const url = `http://127.0.0.1:${server.address().port}/sales`;

    currentUser = {
      role: 'admin',
      modulesAccess: { all: true },
      company: {
        subscription: {
          status: 'active',
          currentPeriodEnd: new Date(Date.now() + 86400000),
          plan: { allowedModules: ['sales'] },
        },
      },
    };
    assert.equal((await fetch(url)).status, 200);

    currentUser.company.subscription.plan.allowedModules = ['finance'];
    assert.equal((await fetch(url)).status, 403);

    currentUser.company.subscription.plan.allowedModules = ['sales'];
    currentUser.company.subscription.currentPeriodEnd = new Date(Date.now() - 86400000);
    assert.equal((await fetch(url)).status, 403);

    currentUser = { role: 'admin', modulesAccess: { all: true } };
    assert.equal((await fetch(url)).status, 403);

    currentUser = superAdminUser;
    assert.equal((await fetch(url)).status, 200);
  });

  test('4. Express route ordering prevents dynamic :id routes from shadowing static paths', () => {
    const empRouter = require('../routes/employees');
    const empPaths = empRouter.stack.filter((l) => l.route).map((l) => `${Object.keys(l.route.methods).join(',')} ${l.route.path}`);
    assert.ok(empPaths.indexOf('get /leaves/summary') < empPaths.indexOf('get /leaves/:id'));

    const hrmRouter = require('../routes/hrm');
    const hrmRoutes = hrmRouter.stack
      .filter((l) => l.route)
      .map((l) => ({ methods: Object.keys(l.route.methods), path: l.route.path }));
    const findRouteIdx = (path, method) => hrmRoutes.findIndex((r) => r.path === path && (!method || r.methods.includes(method)));

    const exitIdIdx = findRouteIdx('/exit/:id', 'get');
    assert.ok(findRouteIdx('/exit/pending-approvals', 'get') < exitIdIdx);
    assert.ok(findRouteIdx('/exit/my-tasks', 'get') < exitIdIdx);
    assert.ok(findRouteIdx('/exit/interviews', 'get') < exitIdIdx);
    assert.ok(findRouteIdx('/exit/tasks/:taskId', 'put') < exitIdIdx);

    const skillGetIdIdx = findRouteIdx('/skills/:id', 'get');
    const skillPutIdIdx = findRouteIdx('/skills/:id', 'put');
    assert.ok(findRouteIdx('/skills/proficiency-levels', 'get') < skillGetIdIdx);
    assert.ok(findRouteIdx('/skills/configuration', 'get') < skillGetIdIdx);
    assert.ok(findRouteIdx('/skills/certifications/expiring', 'get') < skillGetIdIdx);
    assert.ok(findRouteIdx('/skills/analytics/heatmap', 'get') < skillGetIdIdx);
    assert.ok(findRouteIdx('/skills/configuration', 'put') < skillPutIdIdx);
    assert.ok(findRouteIdx('/skills/configuration/reset', 'post') < skillPutIdIdx);

    const perfRouter = require('../routes/performance');
    const perfPaths = perfRouter.stack.filter((l) => l.route).map((l) => l.route.path);
    assert.ok(perfPaths.includes('/self-review/:id'));
    assert.ok(perfPaths.includes('/manager-review/:id'));
  });

  test('5. tenantHelper invalidateTenantCache & applyTenantScope handle quotations, proposals, and super_admin safely', async () => {
    assert.doesNotThrow(() => invalidateTenantCache(companyA));

    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: adminUser._id }])],
      [Employee, 'find', () => makeChain([])],
      [Employee, 'findOne', () => makeChain(null)],
    ]);
    try {
      const qScope = await applyTenantScope({}, adminUser, 'quotation');
      assert.ok(qScope.$or, 'quotation scope for tenant admin must restrict by tenantCompany/createdBy');

      const pScope = await applyTenantScope({}, adminUser, 'proposal');
      assert.ok(pScope.$or, 'proposal scope for tenant admin must restrict by tenantCompany/createdBy');

      const saScope = await applyTenantScope({ existing: true }, superAdminUser, 'quotation');
      assert.deepEqual(saScope, { existing: true });
    } finally {
      restore();
    }
  });

  test('6. dealController validates ObjectId and strips protected tenant fields on update', async () => {
    const badRes = createMockRes();
    await dealController.updateDeal({ params: { id: 'not-an-id' }, user: adminUser, body: {} }, badRes);
    assert.equal(badRes.statusCode, 400);

    const dealId = new mongoose.Types.ObjectId();
    let capturedUpdate = null;
    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: adminUser._id }])],
      [Employee, 'find', () => makeChain([])],
      [Employee, 'findOne', () => makeChain(null)],
      [Deal, 'findOne', async () => ({ _id: dealId, assignedTo: adminUser._id })],
      [Deal, 'findOneAndUpdate', (_filter, update) => {
        capturedUpdate = update;
        return makeChain({ _id: dealId, ...update });
      }],
      [DealActivity, 'create', async () => ({})],
    ]);

    try {
      const res = createMockRes();
      await dealController.updateDeal({
        params: { id: dealId.toString() },
        user: adminUser,
        body: {
          title: 'Updated Deal',
          tenantCompany: companyB,
          createdBy: companyB,
          isDeleted: true,
          _id: companyB,
        },
      }, res);

      assert.equal(res.statusCode, 200);
      assert.equal(capturedUpdate.title, 'Updated Deal');
      assert.equal(capturedUpdate.tenantCompany, undefined);
      assert.equal(capturedUpdate.createdBy, undefined);
      assert.equal(capturedUpdate.isDeleted, undefined);
      assert.equal(capturedUpdate._id, undefined);
    } finally {
      restore();
    }
  });

  test('7. pipelineStageController returns 400 cleanly when req.body or name is missing', async () => {
    const res = createMockRes();
    await pipelineStageController.createStage({ user: adminUser }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.success, false);
  });

  test('8. finance/reportController blocks NoSQL query operator injection on exports', async () => {
    let capturedFilter = null;
    const restore = stubMethods([
      [User, 'find', () => makeChain([])],
      [Employee, 'find', () => makeChain([])],
      [Invoice, 'find', (filter) => {
        capturedFilter = filter;
        return makeChain([]);
      }],
    ]);

    try {
      const res = createMockRes();
      await reportController.exportInvoices({
        user: adminUser,
        query: { status: { $ne: 'draft' }, company: companyB.toString() },
      }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(capturedFilter.status, undefined, 'Object operator must be dropped');
      assert.ok(JSON.stringify(capturedFilter).includes(String(companyA)), 'Filter must scope to requester company');
      assert.ok(!JSON.stringify(capturedFilter).includes(String(companyB)), 'Tenant company must not be overridden by query');
    } finally {
      restore();
    }
  });

  test('9. dashboardController.getNotifications uses valid Notification fields without StrictPopulateError', async () => {
    let notifQuery = null;
    const restore = stubMethods([
      [User, 'find', () => makeChain([])],
      [Employee, 'find', () => makeChain([])],
      [Notification, 'find', (q) => {
        notifQuery = q;
        return makeChain([{ _id: 'n1', type: 'info', title: 'Hi', message: 'Test', createdAt: new Date() }]);
      }],
      [Leave, 'countDocuments', async () => 1],
      [JobApplication, 'countDocuments', async () => 2],
      [Invoice, 'countDocuments', async () => 3],
      [Payroll, 'countDocuments', async () => 0],
    ]);

    try {
      const res = createMockRes();
      await dashboardController.getNotifications({ user: adminUser }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(notifQuery.user, adminUser._id);
      assert.equal(notifQuery.isRead, false);
      assert.equal(res.body.data.systemAlerts.pendingLeaves, 1);
      assert.equal(res.body.data.systemAlerts.overdueInvoices, 3);
    } finally {
      restore();
    }
  });

  test('10. recruitmentController queries published public jobs and maps SalaryStructure & OnboardingTask correctly on hire', async () => {
    let capturedPublicFilter = null;
    let createdSalary = null;
    let insertedTasks = null;
    const applicantId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();

    const restore = stubMethods([
      [User, 'find', () => makeChain([])],
      [Employee, 'find', () => makeChain([])],
      [JobPosting, 'find', (filter) => {
        capturedPublicFilter = filter;
        return makeChain([]);
      }],
      [JobApplication, 'findOne', () => makeChain({
        _id: applicantId,
        applicantName: 'Asha Rao',
        email: 'asha@example.com',
        company: companyA,
        jobPosting: { department: 'Engineering', title: 'Backend Dev', company: companyA },
        save: async () => {},
      })],
      [OfferLetter, 'updateOne', async (filter, changes) => {
        assert.equal(String(filter._id), String(applicantId));
        assert.equal(String(changes.$set.employeeId), String(empId));
        assert.equal(changes.$set.employeeCreated, true);
        return { modifiedCount: 1 };
      }],
      [OfferLetter, 'findOne', async () => ({
        _id: applicantId,
        joiningDate: new Date('2026-12-10'),
        salaryDetails: { basic: 40000, hra: 10000, allowances: 5000 },
      })],
      [User, 'findOne', async () => null],
      [User, 'create', async (doc) => ({ _id: userId, ...doc })],
      [Employee, 'findOne', async () => null],
      [Employee, 'countDocuments', async () => 9],
      [Employee, 'exists', async () => false],
      [Employee, 'create', async (doc) => ({ _id: empId, ...doc })],
      [SalaryStructure, 'create', async (doc) => {
        createdSalary = doc;
        return doc;
      }],
      [OnboardingTask, 'insertMany', async (docs) => {
        insertedTasks = docs;
        return docs;
      }],
      [ActivityLog, 'create', async () => ({})],
    ]);

    try {
      const pubRes = createMockRes();
      await recruitmentController.getPublicJobPostings({}, pubRes);
      assert.equal(pubRes.statusCode, 200);
      assert.ok(capturedPublicFilter.status.$in.includes('published'));

      const badHire = createMockRes();
      await recruitmentController.hireApplicant({ params: { id: 'bad' }, user: adminUser, body: {} }, badHire);
      assert.equal(badHire.statusCode, 400);

      const hireRes = createMockRes();
      await recruitmentController.hireApplicant({
        params: { id: applicantId.toString() },
        user: adminUser,
        body: {},
        ip: '127.0.0.1',
      }, hireRes);
      assert.equal(hireRes.statusCode, 201);
      assert.equal(createdSalary.basic, 40000);
      assert.deepEqual(createdSalary.allowances, { hra: 10000, other: 5000 });
      assert.equal(createdSalary.grossSalary, 55000);
      assert.ok(createdSalary.effectiveFrom instanceof Date);
      assert.equal(String(insertedTasks[0].assignedTo), String(userId));
    } finally {
      restore();
    }
  });

  test('11. performanceController supports populated req.user.role object and overallRating/rating', async () => {
    const reviewId = new mongoose.Types.ObjectId();
    let updatedPayload = null;
    const mockReviewDoc = {
      _id: reviewId,
      status: 'self_submitted',
    };
    const restore = stubMethods([
      [User, 'find', () => makeChain([])],
      [Employee, 'find', () => makeChain([])],
      [PerformanceReview, 'findOne', async () => mockReviewDoc],
      [PerformanceReview, 'findOneAndUpdate', async (_q, update) => {
        updatedPayload = update;
        return { _id: reviewId, ...update };
      }],
    ]);

    try {
      const res = createMockRes();
      await performanceController.submitManagerReview({
        params: { id: reviewId.toString() },
        user: adminUser,
        body: { rating: 4.5, feedback: 'Strong delivery' },
      }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(updatedPayload.finalRating, 4.5);
      assert.equal(updatedPayload.status, 'completed');
    } finally {
      restore();
    }
  });

  test('12. payrollController blocks employee IDOR and generatePayrollPDF survives missing nested subobjects', async () => {
    const ownEmpId = new mongoose.Types.ObjectId();
    const otherEmpId = new mongoose.Types.ObjectId();
    const normalUser = { _id: new mongoose.Types.ObjectId(), role: { slug: 'employee' }, company: companyA };

    const restore = stubMethods([
      [Employee, 'findOne', () => makeChain({ _id: ownEmpId })],
    ]);

    try {
      const res = createMockRes();
      await payrollController.getSalarySlips({
        user: normalUser,
        query: { employeeId: otherEmpId.toString() },
      }, res);
      assert.equal(res.statusCode, 403);
    } finally {
      restore();
    }

    const pdfResult = await generatePayrollPDF(
      {
        _id: new mongoose.Types.ObjectId(),
        month: 11,
        year: 2026,
        basicSalary: 50000,
        grossSalary: 60000,
        netSalary: 54000,
        deductions: { pf: 1800, tds: 4200, total: 6000 },
        paymentStatus: 'paid',
      },
      {
        user: { name: 'Riya Verma', email: 'riya@example.com' },
        department: 'Sales',
        designation: 'Executive',
      }
    );
    try {
      assert.ok(pdfResult && pdfResult.filePath, 'generatePayrollPDF must return file metadata');
      assert.ok(fs.existsSync(pdfResult.filePath), 'Generated payslip PDF file must exist on disk');
      const header = fs.readFileSync(pdfResult.filePath).subarray(0, 5).toString('utf8');
      assert.equal(header, '%PDF-');
    } finally {
      if (pdfResult?.filePath && fs.existsSync(pdfResult.filePath)) {
        fs.unlinkSync(pdfResult.filePath);
      }
    }
  });

  test('13. sales/dashboardController scopes SLA follow-ups, employee queries, and aggregations by tenant', async () => {
    const recordedFollowUpFilters = [];
    const recordedLeadAggMatches = [];
    const recordedFollowUpAggMatches = [];
    let recordedEmployeeFilter = null;

    const restore = stubMethods([
      [User, 'find', () => makeChain([])],
      [Employee, 'find', (filter) => {
        if (filter && JSON.stringify(filter).includes('"status":"active"')) recordedEmployeeFilter = filter;
        return makeChain([]);
      }],
      [Employee, 'findOne', () => makeChain(null)],
      [Lead, 'countDocuments', async () => 0],
      [Lead, 'find', () => makeChain([])],
      [Lead, 'aggregate', async (pipeline) => {
        recordedLeadAggMatches.push(pipeline?.[0]?.$match || {});
        return [];
      }],
      [Client, 'countDocuments', async () => 0],
      [Deal, 'countDocuments', async () => 0],
      [Deal, 'find', () => makeChain([])],
      [Deal, 'aggregate', async () => []],
      [Activity, 'find', () => makeChain([])],
      [Activity, 'countDocuments', async () => 0],
      [FollowUp, 'countDocuments', async (filter) => {
        recordedFollowUpFilters.push(filter);
        return 0;
      }],
      [FollowUp, 'aggregate', async (pipeline) => {
        recordedFollowUpAggMatches.push(pipeline?.[0]?.$match || {});
        return [];
      }],
      [Proposal, 'countDocuments', async () => 0],
      [Quotation, 'countDocuments', async () => 0],
    ]);

    try {
      const res = createMockRes();
      await salesDashboardController.getDashboardStats({ user: adminUser, query: {} }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(recordedEmployeeFilter, null, 'Non-super-admin admin must not load team leaderboard Employee.find');
      assert.ok(recordedFollowUpFilters.length >= 4);
      for (const f of recordedFollowUpFilters) {
        assert.ok(JSON.stringify(f).includes(String(companyA)), 'Every FollowUp countDocuments must be tenant scoped');
      }
      for (const m of recordedLeadAggMatches) {
        assert.ok(JSON.stringify(m).includes(String(companyA)), 'Every Lead.aggregate must be tenant scoped');
      }
      for (const m of recordedFollowUpAggMatches) {
        assert.ok(JSON.stringify(m).includes(String(companyA)), 'Every FollowUp.aggregate must be tenant scoped');
      }
    } finally {
      restore();
    }
  });

  test('14. Super Admin cashflow routes are registered and calculate deal collections vs expenses without double-counting', async () => {
    const dashRouter = require('../routes/dashboard');
    const paths = dashRouter.stack.filter((l) => l.route).map((l) => `${Object.keys(l.route.methods).join(',')} ${l.route.path}`);
    assert.ok(paths.includes('get /superadmin/cashflow'));
    assert.ok(paths.includes('post /superadmin/cashflow/deal-payment'));
    assert.ok(paths.includes('delete /superadmin/cashflow/deal-payment/:id'));
    assert.ok(paths.includes('post /superadmin/cashflow/expenses'));
    assert.ok(paths.includes('post /superadmin/cashflow/expenses/:id/repeat'));
    assert.ok(paths.includes('put /superadmin/cashflow/expenses/:id'));
    assert.ok(paths.includes('patch /superadmin/cashflow/expenses/:id/status'));
    assert.ok(paths.includes('delete /superadmin/cashflow/expenses/:id'));

    const dealId = new mongoose.Types.ObjectId();
    const invId = new mongoose.Types.ObjectId();

    const restore = stubMethods([
      [Deal, 'find', () => makeChain([{ _id: dealId, title: 'Enterprise ERP Deal', value: 100000, stage: 'closed-won', status: 'won', wonDate: new Date() }])],
      [Invoice, 'find', () => makeChain([{ _id: invId, relatedDeal: dealId, invoiceNumber: 'INV-100', total: 60000, amountPaid: 40000, status: 'partially-paid' }])],
      [Payment, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), invoice: { _id: invId, relatedDeal: dealId }, relatedDeal: dealId, amount: 40000, refundedAmount: 0, status: 'completed', paidAt: new Date() },
        { _id: new mongoose.Types.ObjectId(), invoice: null, relatedDeal: { _id: dealId, title: 'Enterprise ERP Deal' }, amount: 20000, refundedAmount: 0, status: 'completed', paidAt: new Date() },
      ])],
      [Expense, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), title: 'Setup Vendor', category: 'vendor-payout', vendor: 'Vendor A', amount: 10000, tax: 1800, total: 11800, status: 'approved', relatedDeal: { _id: dealId, title: 'Enterprise ERP Deal' }, date: new Date() },
        { _id: new mongoose.Types.ObjectId(), title: 'Office Rent', category: 'office-rent', expenseType: 'office', isRecurring: true, recurringFrequency: 'monthly', vendor: 'Landlord', amount: 5000, tax: 0, total: 5000, status: 'paid', relatedDeal: null, date: new Date() },
        { _id: new mongoose.Types.ObjectId(), title: 'Pending Tool', category: 'tools', vendor: 'SaaS Co', amount: 3000, tax: 0, total: 3000, status: 'pending', relatedDeal: null, date: new Date() },
      ])],
      [Payroll, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), netSalary: 8000, status: 'paid', paidAt: new Date() },
      ])],
    ]);

    try {
      const res = createMockRes();
      await superAdminCashflowController.getSuperAdminCashflow({ user: superAdminUser, query: {} }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.data.closedDeals.length, 1);
      const row = res.body.data.closedDeals[0];
      assert.equal(row.receivedAmount, 60000, 'Must sum invoice payment + direct advance without double counting');
      assert.equal(row.pendingAmount, 40000);
      assert.equal(row.expenseAmount, 11800);
      assert.equal(row.netProfit, 48200);
      assert.equal(row.paymentStatus, 'partial');
      assert.equal(res.body.data.summary.totalReceived, 60000);
      assert.equal(res.body.data.summary.totalSpent, 16800);
      assert.equal(res.body.data.summary.officeOverheadTotal, 5000);
      assert.equal(res.body.data.summary.dealExpensesTotal, 11800);
      assert.equal(res.body.data.summary.payrollPaidTotal, 8000);
      assert.equal(res.body.data.summary.pendingExpensesTotal, 3000);
      assert.equal(res.body.data.summary.netBalance, 43200);
      assert.equal(res.body.data.summary.netAfterPayroll, 35200);
      assert.ok(res.body.data.categoryBreakdown.some((c) => c.category === 'office-rent' && c.total === 5000));
    } finally {
      restore();
    }
  });

  test('15. Super Admin cashflow records direct deal payments, prevents invoice overpayment, and manages office/recurring expenses', async () => {
    const dealId = new mongoose.Types.ObjectId();
    const invId = new mongoose.Types.ObjectId();
    let savedExpense = null;

    const restore = stubMethods([
      [Deal, 'findOne', () => makeChain({ _id: dealId, title: 'Closed Deal', tenantCompany: companyA, client: null })],
      [Invoice, 'findOne', async () => ({ _id: invId, total: 5000, amountPaid: 4000 })],
      [Payment, 'create', async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc })],
      [Expense, 'create', async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc, total: Number(doc.amount) + (Number(doc.amount) * Number(doc.taxRate || 0)) / 100 })],
      [Expense, 'findOne', async () => ({
        _id: new mongoose.Types.ObjectId(),
        title: 'Office Rent',
        category: 'office-rent',
        expenseType: 'office',
        vendor: 'Landlord',
        amount: 25000,
        taxRate: 0,
        isRecurring: true,
        recurringFrequency: 'monthly',
        status: 'pending',
        save: async function save() {
          savedExpense = this;
          return this;
        },
      })],
      [ActivityLog, 'create', async () => ({})],
    ]);

    try {
      const overPayRes = createMockRes();
      await superAdminCashflowController.recordDealPayment({
        user: superAdminUser,
        body: { dealId: dealId.toString(), invoiceId: invId.toString(), amount: 2500 },
      }, overPayRes);
      assert.equal(overPayRes.statusCode, 400, 'Overpayment beyond invoice balance due must return 400');

      const directPayRes = createMockRes();
      await superAdminCashflowController.recordDealPayment({
        user: superAdminUser,
        body: { dealId: dealId.toString(), amount: 15000, method: 'UPI', reference: 'UTR123' },
        ip: '127.0.0.1',
      }, directPayRes);
      assert.equal(directPayRes.statusCode, 201);
      assert.equal(String(directPayRes.body.data.relatedDeal), String(dealId));
      assert.equal(directPayRes.body.data.invoice, null);

      const expRes = createMockRes();
      await superAdminCashflowController.createSuperAdminExpense({
        user: superAdminUser,
        body: { title: 'Deal Commission', category: 'vendor-payout', vendor: 'Partner X', amount: 1000, taxRate: 18, relatedDeal: dealId.toString() },
        ip: '127.0.0.1',
      }, expRes);
      assert.equal(expRes.statusCode, 201);
      assert.equal(expRes.body.data.total, 1180);
      assert.equal(expRes.body.data.expenseType, 'deal');

      const officeExpRes = createMockRes();
      await superAdminCashflowController.createSuperAdminExpense({
        user: superAdminUser,
        body: { title: 'Monthly Bijli Bill', category: 'electricity-utilities', vendor: 'DHBVN', amount: 4500, isRecurring: true },
        ip: '127.0.0.1',
      }, officeExpRes);
      assert.equal(officeExpRes.statusCode, 201);
      assert.equal(officeExpRes.body.data.expenseType, 'office');
      assert.equal(officeExpRes.body.data.recurringFrequency, 'monthly');

      const repeatRes = createMockRes();
      await superAdminCashflowController.repeatSuperAdminExpense({
        params: { id: new mongoose.Types.ObjectId().toString() },
        user: superAdminUser,
        body: {},
        ip: '127.0.0.1',
      }, repeatRes);
      assert.equal(repeatRes.statusCode, 201);
      assert.equal(repeatRes.body.data.category, 'office-rent');
      assert.equal(repeatRes.body.data.amount, 25000);

      const statusRes = createMockRes();
      await superAdminCashflowController.updateSuperAdminExpenseStatus({
        params: { id: new mongoose.Types.ObjectId().toString() },
        user: superAdminUser,
        body: { status: 'paid' },
        ip: '127.0.0.1',
      }, statusRes);
      assert.equal(statusRes.statusCode, 200);
      assert.equal(savedExpense.status, 'paid');
    } finally {
      restore();
    }
  });

  test('16. sales/dashboardController isolates individual salesperson view and omits leaderboard/calling stats', async () => {
    const repEmpId = new mongoose.Types.ObjectId();
    const repUserId = new mongoose.Types.ObjectId();
    const salesRepUser = {
      _id: repUserId,
      role: { slug: 'sales_employee' },
      company: companyA,
    };

    const recordedLeadCounts = [];
    const recordedDealCounts = [];
    let teamEmployeesQueried = false;

    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: repUserId }])],
      [Employee, 'findOne', () => makeChain({ _id: repEmpId })],
      [Employee, 'find', (filter) => {
        if (JSON.stringify(filter || {}).toLowerCase().includes('sales')) {
          teamEmployeesQueried = true;
        }
        return makeChain([]);
      }],
      [Deal, 'find', () => makeChain([])],
      [Deal, 'countDocuments', async (filter) => {
        recordedDealCounts.push(filter);
        return 0;
      }],
      [Deal, 'aggregate', async () => []],
      [Lead, 'countDocuments', async (filter) => {
        recordedLeadCounts.push(filter);
        return 0;
      }],
      [Lead, 'find', () => makeChain([])],
      [Lead, 'aggregate', async () => []],
      [Client, 'countDocuments', async () => 0],
      [Activity, 'countDocuments', async () => 0],
      [Activity, 'find', () => makeChain([])],
      [FollowUp, 'countDocuments', async () => 0],
      [FollowUp, 'aggregate', async () => []],
      [Proposal, 'countDocuments', async () => 0],
      [Quotation, 'countDocuments', async () => 0],
    ]);

    try {
      invalidateTenantCache(companyA);
      const res = createMockRes();
      await salesDashboardController.getDashboardStats({ user: salesRepUser, query: { period: '30' } }, res);
      assert.equal(res.statusCode, 200);
      assert.equal(res.body.data.isPersonalView, true);
      assert.deepEqual(res.body.data.employeeCallingStats, []);
      assert.deepEqual(res.body.data.leaderboard, []);
      assert.equal(teamEmployeesQueried, false, 'Sales rep view must not query peer sales employees');
      assert.ok(recordedLeadCounts.length > 0);
      assert.ok(recordedDealCounts.length > 0);
      assert.ok(JSON.stringify(recordedLeadCounts[0]).includes(String(repEmpId)), 'Lead counts must filter by own employee ID');
      assert.ok(JSON.stringify(recordedDealCounts[0]).includes(String(repUserId)), 'Deal counts must filter by own user ID');
    } finally {
      restore();
    }
  });

  test('17. client, deal, contact, quotation, proposal, and lead export enforce per-salesperson ownership', async () => {
    const repEmpId = new mongoose.Types.ObjectId();
    const repUserId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();
    const otherEmpId = new mongoose.Types.ObjectId();
    const salesRepUser = {
      _id: repUserId,
      role: { slug: 'sales_rep' }, // custom non-manager role slug
      company: companyA,
    };

    let clientFilter = null;
    let dealListFilter = null;
    let contactListFilter = null;
    let quotationFilter = null;
    let proposalFilter = null;
    let exportLeadFilter = null;

    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: repUserId }, { _id: otherUserId }])],
      [Employee, 'findOne', () => makeChain({ _id: repEmpId })],
      [Employee, 'find', () => makeChain([{ _id: repEmpId }, { _id: otherEmpId }])],
      [Company, 'findById', () => makeChain({ _id: companyA, securitySettings: {} })],
      [Client, 'find', (filter) => {
        clientFilter = filter;
        return makeChain([]);
      }],
      [Client, 'countDocuments', async () => 0],
      [Client, 'aggregate', async () => []],
      [Deal, 'find', (filter) => {
        dealListFilter = filter;
        return makeChain([]);
      }],
      [Deal, 'countDocuments', async () => 0],
      [Deal, 'aggregate', async () => []],
      [Deal, 'findOne', () => makeChain({ _id: new mongoose.Types.ObjectId(), assignedTo: { _id: otherUserId }, createdBy: otherUserId, isDeleted: false })],
      [Contact, 'find', (filter) => {
        contactListFilter = filter;
        return makeChain([]);
      }],
      [Contact, 'countDocuments', async () => 0],
      [Quotation, 'find', (filter) => {
        quotationFilter = filter;
        return makeChain([]);
      }],
      [Quotation, 'countDocuments', async () => 0],
      [Quotation, 'aggregate', async () => []],
      [Proposal, 'find', (filter) => {
        proposalFilter = filter;
        return makeChain([]);
      }],
      [Proposal, 'countDocuments', async () => 0],
      [Lead, 'find', (filter) => {
        exportLeadFilter = filter;
        return makeChain([]);
      }],
    ]);

    try {
      invalidateTenantCache(companyA);

      // Clients scoped for custom sales role
      const clientRes = createMockRes();
      await salesClientController.getClients({ user: salesRepUser, query: {} }, clientRes);
      assert.equal(clientRes.statusCode, 200);
      assert.ok(JSON.stringify(clientFilter).includes(String(repEmpId)));

      // Deals ignore ?assignedTo=colleague and block colleague's deal by ID
      const dealListRes = createMockRes();
      await dealController.getDeals({ user: salesRepUser, query: { assignedTo: otherUserId.toString() } }, dealListRes);
      assert.equal(dealListRes.statusCode, 200);
      assert.ok(
        !dealListFilter.$and?.some((clause) => String(clause?.assignedTo) === String(otherUserId)),
        'Non-manager must not override assignedTo via query'
      );
      assert.ok(JSON.stringify(dealListFilter).includes(String(repUserId)));

      const dealOneRes = createMockRes();
      await dealController.getDealById({ user: salesRepUser, params: { id: new mongoose.Types.ObjectId().toString() } }, dealOneRes);
      assert.equal(dealOneRes.statusCode, 403);

      // Contacts remain isolated even when query specifies colleague or employee profile is present
      const contactRes = createMockRes();
      await contactController.getAllContacts({ user: salesRepUser, query: { assignedTo: otherEmpId.toString() } }, contactRes);
      assert.equal(contactRes.statusCode, 200);
      assert.ok(!JSON.stringify(contactListFilter).includes(String(otherEmpId)));

      // Quotations & Proposals scoped to rep
      const qRes = createMockRes();
      await quotationController.getQuotations({ user: salesRepUser, query: {} }, qRes);
      assert.equal(qRes.statusCode, 200);
      assert.ok(JSON.stringify(quotationFilter).includes(String(repUserId)));

      const pRes = createMockRes();
      await proposalController.getProposals({ user: salesRepUser, query: {} }, pRes);
      assert.equal(pRes.statusCode, 200);
      assert.ok(JSON.stringify(proposalFilter).includes(String(repUserId)));

      // Lead export CSV filtered to rep's own leads
      await new Promise((resolve, reject) => {
        const csvRes = {
          headers: {},
          setHeader(k, v) { this.headers[k] = v; },
          write() { return true; },
          end() {
            this.ended = true;
            resolve();
          },
          on() {},
          once() {},
          emit() {},
        };
        leadImportController.exportLeads({ user: salesRepUser }, csvRes, (err) => {
          if (err) reject(err);
        });
      });
      assert.ok(JSON.stringify(exportLeadFilter).includes(String(repEmpId)));
    } finally {
      restore();
    }
  });

  test('18. search, reports, routing, aiCalling, whatsappInbox, and realEstate enforce per-salesperson isolation', async () => {
    const repEmpId = new mongoose.Types.ObjectId();
    const repUserId = new mongoose.Types.ObjectId();
    const otherLeadId = new mongoose.Types.ObjectId();
    const salesRepUser = {
      _id: repUserId,
      role: {
        slug: 'sales_employee',
        modules: ['sales'],
      },
      company: companyA,
    };

    let searchLeadQuery = null;
    let leadReportMatch = null;
    let salesReportMatch = null;
    let aiCallFindQuery = null;
    let aiCallAggPipeline = null;
    let waAggPipeline = null;
    let reVisitQuery = null;

    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: repUserId }])],
      [Employee, 'findOne', () => makeChain({ _id: repEmpId })],
      [Employee, 'find', () => makeChain([{ _id: repEmpId }])],
      [Lead, 'find', (q) => {
        searchLeadQuery = q;
        return makeChain([]);
      }],
      [Lead, 'findOne', () => makeChain(null)],
      [Lead, 'aggregate', async (pipeline) => {
        leadReportMatch = pipeline[0]?.$match || null;
        return [];
      }],
      [Contact, 'find', () => makeChain([])],
      [Deal, 'find', () => makeChain([])],
      [Deal, 'aggregate', async (pipeline) => {
        salesReportMatch = pipeline[0]?.$match || null;
        return [];
      }],
      [Project, 'find', () => makeChain([])],
      [Client, 'find', () => makeChain([])],
      [require('../models/Task'), 'find', () => makeChain([])],
      [require('../models/Invoice'), 'find', () => makeChain([])],
      [AiCallLog, 'find', (q) => {
        aiCallFindQuery = q;
        return makeChain([]);
      }],
      [AiCallLog, 'countDocuments', async () => 0],
      [AiCallLog, 'aggregate', async (pipeline) => {
        aiCallAggPipeline = pipeline;
        return [];
      }],
      [WhatsAppMessage, 'aggregate', async (pipeline) => {
        waAggPipeline = pipeline;
        return [];
      }],
      [RealEstateSiteVisit, 'find', (q) => {
        reVisitQuery = q;
        return makeChain([]);
      }],
    ]);

    try {
      invalidateTenantCache(companyA);

      // Global search keeps both search $or and personal owner $or
      const searchRes = createMockRes();
      await searchController.globalSearch({ user: salesRepUser, query: { q: 'acme' } }, searchRes);
      assert.equal(searchRes.statusCode, 200);
      assert.ok(Array.isArray(searchLeadQuery?.$and), 'globalSearch must use $and to preserve personal filter alongside search regex');
      assert.ok(JSON.stringify(searchLeadQuery).includes(String(repEmpId)));
      assert.deepEqual(searchRes.body.data.employees, []);

      // Reports enforce tenant + personal scope; marketing ROI returns 403
      const convRes = createMockRes();
      await reportsController.getLeadConversionReport({ user: salesRepUser, query: {} }, convRes);
      assert.equal(convRes.statusCode, 200);
      assert.ok(JSON.stringify(leadReportMatch).includes(String(repEmpId)));

      const perfRes = createMockRes();
      await reportsController.getSalesPerformanceReport({ user: salesRepUser, query: {} }, perfRes);
      assert.equal(perfRes.statusCode, 200);
      assert.ok(JSON.stringify(salesReportMatch).includes(String(repUserId)));

      const mktRes = createMockRes();
      await reportsController.getMarketingROIReport({ user: salesRepUser, query: {} }, mktRes);
      assert.equal(mktRes.statusCode, 403);

      // Lead routing settings blocked for individual salesperson
      const routingRes = createMockRes();
      await leadRoutingController.getLeadRoutingConfig({ user: salesRepUser }, routingRes);
      assert.equal(routingRes.statusCode, 403);

      // AI Calling logs & trigger scoped
      const aiRes = createMockRes();
      await aiCallingController.getAiCallLogs({ user: salesRepUser, query: {} }, aiRes);
      assert.equal(aiRes.statusCode, 200);
      assert.ok(JSON.stringify(aiCallFindQuery).includes(String(repUserId)));
      assert.ok(JSON.stringify(aiCallAggPipeline[0]).includes(String(repUserId)));

      const callBlockRes = createMockRes();
      await aiCallingController.triggerLeadAiCall({ user: salesRepUser, params: { id: otherLeadId.toString() }, body: {} }, callBlockRes);
      assert.equal(callBlockRes.statusCode, 404);

      // WhatsApp inbox threads scoped
      const waRes = createMockRes();
      await whatsappInboxController.getInboxThreads({ user: salesRepUser, query: {} }, waRes);
      assert.equal(waRes.statusCode, 200);
      assert.ok(JSON.stringify(waAggPipeline[0]).includes(String(repEmpId)));

      // Real Estate site visits scoped to agent
      const reRes = createMockRes();
      await realEstateController.getSiteVisits({ user: salesRepUser, query: {} }, reRes);
      assert.equal(reRes.statusCode, 200);
      assert.ok(JSON.stringify(reVisitQuery).includes(String(repEmpId)));
    } finally {
      restore();
    }
  });

  test('19. employeeDashboardController computes live own working hours & metrics and employee panels enforce self-only isolation', async () => {
    const empId = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const normalEmpUser = {
      _id: userId,
      name: 'Rajesh',
      role: { slug: 'sales_employee' },
      company: companyA,
    };

    const twoAndHalfHoursAgo = new Date(Date.now() - 2.5 * 3600000);
    const yesterday = new Date(Date.now() - 24 * 3600000);
    const todayAttDoc = {
      _id: new mongoose.Types.ObjectId(),
      employee: empId,
      date: new Date(),
      checkIn: twoAndHalfHoursAgo,
      checkOut: null,
      hoursWorked: 0,
      status: 'present',
    };
    const yesterdayAttDoc = {
      _id: new mongoose.Types.ObjectId(),
      employee: empId,
      date: yesterday,
      checkIn: new Date(yesterday.getTime() - 8 * 3600000),
      checkOut: yesterday,
      hoursWorked: 8,
      status: 'present',
    };

    const recordedAttendanceQueries = [];
    let recordedGoalQuery = null;
    let recordedReviewQuery = null;
    let recordedTimesheetQuery = null;

    const restore = stubMethods([
      [User, 'find', () => makeChain([{ _id: userId }])],
      [Employee, 'findOne', () => makeChain({ _id: empId, user: userId, employeeId: 'EMP-101', department: 'Sales', designation: 'Executive' })],
      [Employee, 'find', () => makeChain([{ _id: empId }])],
      [Attendance, 'findOne', () => makeChain(todayAttDoc)],
      [Attendance, 'find', (q) => {
        recordedAttendanceQueries.push(q);
        return makeChain([todayAttDoc, yesterdayAttDoc]);
      }],
      [Attendance, 'countDocuments', async () => 2],
      [Task, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), title: 'Follow up lead', status: 'pending', priority: 'high', dueDate: new Date() },
        { _id: new mongoose.Types.ObjectId(), title: 'Send deck', status: 'completed', priority: 'medium', dueDate: yesterday },
      ])],
      [LeaveBalance, 'findOne', () => makeChain({
        _id: new mongoose.Types.ObjectId(),
        employee: empId,
        year: new Date().getFullYear(),
        balances: {
          annual: { total: 15, used: 5, available: 10 },
          casual: { total: 12, used: 5, available: 7 },
          sick: { total: 10, used: 5, available: 5 },
        },
      })],
      [Leave, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), type: 'casual', startDate: yesterday, endDate: yesterday, days: 1, status: 'approved' },
      ])],
      [Payroll, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), employee: empId, month: 11, year: 2026, grossSalary: 60000, deductions: 4000, netSalary: 56000, status: 'paid' },
      ])],
      [PerformanceReview, 'findOne', () => makeChain({
        _id: new mongoose.Types.ObjectId(),
        finalRating: 4.5,
        cycle: '2026 H2',
        status: 'completed',
      })],
      [PerformanceReview, 'find', (q) => {
        recordedReviewQuery = q;
        return makeChain([]);
      }],
      [Goal, 'find', (q) => {
        recordedGoalQuery = q;
        return makeChain([]);
      }],
      [Timesheet, 'find', (q) => {
        recordedTimesheetQuery = q;
        return makeChain([
          { _id: new mongoose.Types.ObjectId(), employee: empId, date: new Date(), hours: 6.5, workDescription: 'Client calls' },
        ]);
      }],
      [Timesheet, 'countDocuments', async () => 1],
    ]);

    try {
      invalidateTenantCache(companyA);

      // 1. Employee dashboard computes real live hours & personal metrics
      const dashRes = createMockRes();
      await employeeDashboardController.getEmployeeDashboard({ user: normalEmpUser }, dashRes, (e) => { if (e) throw e; });
      assert.equal(dashRes.statusCode, 200);
      assert.ok(dashRes.body.data.attendance.today.hoursWorked >= 2.4 && dashRes.body.data.attendance.today.hoursWorked <= 2.7);
      assert.ok(dashRes.body.data.attendance.monthlyHours >= 10.4);
      assert.equal(dashRes.body.data.attendance.monthlyDays, 2);
      assert.equal(dashRes.body.data.tasks.pending, 1);
      assert.equal(dashRes.body.data.leaveBalance.totalRemaining, 22);
      assert.equal(dashRes.body.data.salarySlip.netSalary, 56000);
      assert.equal(dashRes.body.data.performance.overallRating, 4.5);
      assert.equal(dashRes.body.data.monthlyTimesheetHours, 6.5);

      // 2. Non-manager getAllAttendance restricts strictly to own employee
      const attResult = await attendanceService.getAllAttendance({ department: 'Sales' }, normalEmpUser);
      assert.equal(attResult.success, true);
      const lastAttFilter = recordedAttendanceQueries[recordedAttendanceQueries.length - 1];
      assert.ok(JSON.stringify(lastAttFilter).includes(String(empId)), 'getAllAttendance must force own employee filter');

      // 3. Goals & reviews endpoints isolate non-managers to own records
      const goalsRes = createMockRes();
      await performanceController.getAllGoals({ user: normalEmpUser }, goalsRes);
      assert.equal(goalsRes.statusCode, 200);
      assert.ok(JSON.stringify(recordedGoalQuery).includes(String(empId)));

      const revsRes = createMockRes();
      await performanceController.getAllReviews({ user: normalEmpUser }, revsRes);
      assert.equal(revsRes.statusCode, 200);
      assert.ok(JSON.stringify(recordedReviewQuery).includes(String(empId)));

      // 4. Timesheets filter includes own employee / creator
      const tsRes = createMockRes();
      await timesheetController.getTimesheets({ user: normalEmpUser, query: {} }, tsRes, (e) => { if (e) throw e; });
      assert.equal(tsRes.statusCode, 200);
      assert.ok(JSON.stringify(recordedTimesheetQuery).includes(String(empId)));
      assert.ok(JSON.stringify(recordedTimesheetQuery).includes(String(userId)));
    } finally {
      restore();
    }
  });

  test('20. FollowUp sync, Client/Contact tenantCompany split, Employee.company fallback & tenant backfill preserve legacy & team data', async () => {
    const repUserId = new mongoose.Types.ObjectId();
    const repEmpId = new mongoose.Types.ObjectId();
    const leadId = new mongoose.Types.ObjectId();
    const fuId = new mongoose.Types.ObjectId();

    const capturedFollowUps = [];
    const capturedClients = [];
    const capturedContacts = [];
    let leadBulkOps = [];
    let fuBulkOps = [];
    let singleOrgLeadUpdateCalled = false;

    const restore = stubMethods([
      [Company, 'find', () => makeChain([{ _id: companyA, owner: adminUser._id }])],
      [Company, 'findOne', () => makeChain(null)],
      [Company, 'bulkWrite', async (ops) => ({ modifiedCount: ops.length })],
      [SubscriptionPlan, 'find', () => makeChain([{ _id: new mongoose.Types.ObjectId(), slug: 'starter', allowedModules: ['dashboard', 'employee', 'sales', 'hrm', 'finance'] }])],
      [Project, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Announcement, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Goal, 'updateMany', async () => ({ modifiedCount: 0 })],
      [User, 'findByIdAndUpdate', async () => ({})],
      [User, 'updateOne', async () => ({ modifiedCount: 0 })],
      [User, 'bulkWrite', async () => ({ modifiedCount: 0 })],
      [User, 'updateMany', async () => ({ modifiedCount: 0 })],
      [User, 'find', () => makeChain([{ _id: adminUser._id, role: 'admin', company: companyA }, { _id: repUserId, role: 'sales_employee', company: null }])],
      [Employee, 'findOne', () => makeChain({ _id: repEmpId, company: companyA, user: repUserId })],
      [Employee, 'find', () => makeChain([{ _id: repEmpId, user: repUserId, company: companyA }])],
      [Employee, 'bulkWrite', async () => ({ modifiedCount: 0 })],
      [Employee, 'updateMany', async () => ({ modifiedCount: 0 })],
      [FollowUp, 'create', async (doc) => {
        capturedFollowUps.push(doc);
        return { _id: fuId, ...doc };
      }],
      [FollowUp, 'find', () => makeChain([{ _id: fuId, type: 'lead', relatedId: leadId, company: null }])],
      [FollowUp, 'bulkWrite', async (ops) => {
        fuBulkOps = ops;
        return { modifiedCount: ops.length };
      }],
      [FollowUp, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Client, 'create', async (doc) => {
        capturedClients.push(doc);
        return { _id: new mongoose.Types.ObjectId(), ...doc };
      }],
      [Client, 'find', () => makeChain([])],
      [Client, 'bulkWrite', async () => ({ modifiedCount: 0 })],
      [Client, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Contact, 'create', async (doc) => {
        capturedContacts.push(doc);
        return { _id: new mongoose.Types.ObjectId(), ...doc };
      }],
      [Contact, 'find', () => makeChain([])],
      [Contact, 'bulkWrite', async () => ({ modifiedCount: 0 })],
      [Contact, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Lead, 'find', () => makeChain([{ _id: leadId, tenantCompany: companyA, assignedTo: repEmpId, createdBy: repUserId }])],
      [Lead, 'bulkWrite', async (ops) => {
        leadBulkOps = ops;
        return { modifiedCount: ops.length };
      }],
      [Lead, 'updateMany', async () => {
        singleOrgLeadUpdateCalled = true;
        return { modifiedCount: 1 };
      }],
      [Deal, 'find', () => makeChain([])],
      [Deal, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Proposal, 'find', () => makeChain([])],
      [Proposal, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Quotation, 'find', () => makeChain([])],
      [Quotation, 'updateMany', async () => ({ modifiedCount: 0 })],
      [Activity, 'find', () => makeChain([])],
      [Activity, 'updateMany', async () => ({ modifiedCount: 0 })],
    ]);

    try {
      invalidateTenantCache();

      // 1. User missing User.company resolves company from Employee.company
      const resolvedComp = await getTenantCompanyId({ _id: repUserId, role: 'sales_employee' });
      assert.equal(resolvedComp, String(companyA));

      // 2. Lead remark follow-up propagates lead.tenantCompany into FollowUp.company
      const fakeLead = {
        _id: leadId,
        name: 'Prospect',
        tenantCompany: companyA,
        assignedTo: repEmpId,
        status: 'new',
        leadTemperature: 'warm',
        notes: [],
        save: async () => {},
      };
      await recordLeadRemarkAndFollowUp({
        lead: fakeLead,
        user: { _id: repUserId, name: 'Rep' },
        content: 'Called prospect',
        nextFollowUpDate: '2026-12-06',
        createFollowUpTask: true,
      });
      assert.equal(String(capturedFollowUps[0]?.company), String(companyA));

      // 3. Client & Contact store business name in company and org scope in tenantCompany
      const clientRes = createMockRes();
      await salesClientController.createClient({
        user: adminUser,
        body: { name: 'Asha', company: 'Acme Builders', email: 'asha@acme.test' },
      }, clientRes);
      assert.equal(clientRes.statusCode, 201);
      assert.equal(capturedClients[0].company, 'Acme Builders');
      assert.equal(String(capturedClients[0].tenantCompany), String(companyA));

      const contactRes = createMockRes();
      await contactController.createContact({
        user: adminUser,
        body: { firstName: 'Riya', lastName: 'Sen', email: 'riya@acme.test', company: 'Acme Builders' },
      }, contactRes);
      assert.equal(contactRes.statusCode, 201);
      assert.equal(capturedContacts[0].company, 'Acme Builders');
      assert.equal(String(capturedContacts[0].tenantCompany), String(companyA));

      // 4. FollowUp tenant scope checks assignedTo alongside company/createdBy
      const fuScope = await applyTenantScope({}, adminUser, 'followup');
      assert.ok(fuScope.$or.some((cond) => Boolean(cond.assignedTo)));
      assert.equal(typeof followupController.getFollowUps, 'function');

      // 5. Startup backfill repairs missing FollowUp.company & single-org legacy docs safely
      await migrateTenantOwnershipBackfill();
      assert.equal(fuBulkOps.length, 1);
      assert.equal(String(fuBulkOps[0].updateOne.update.$set.company), String(companyA));
      assert.ok(Array.isArray(leadBulkOps));
      assert.equal(singleOrgLeadUpdateCalled, true);

      // Multi-company database must NOT merge unscoped docs across tenants
      singleOrgLeadUpdateCalled = false;
      Company.find = () => makeChain([{ _id: companyA, owner: adminUser._id }, { _id: companyB }]);
      await migrateTenantOwnershipBackfill();
      assert.equal(singleOrgLeadUpdateCalled, false);
    } finally {
      restore();
    }
  });

  test('21. Lead createdBy visibility, auto Employee fallback, and DailyUpdate IST normalization work consistently', async () => {
    const repUserId = new mongoose.Types.ObjectId();
    const autoEmpId = new mongoose.Types.ObjectId();
    const repUser = {
      _id: repUserId,
      name: 'KG',
      email: 'kg@companyA.test',
      role: 'sales_employee',
      company: companyA,
    };
    const adminCompanyUser = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Admin A',
      role: 'admin',
      company: companyA,
    };

    let capturedLeadQuery = null;
    const capturedDailyQueries = [];
    let empFindCount = 0;

    const restore = stubMethods([
      [Employee, 'findOne', () => {
        empFindCount += 1;
        // First 2 lookups return null so ensureEmployeeForUser exercises auto-creation,
        // subsequent lookups return the newly provisioned Employee.
        return makeChain(empFindCount <= 2 ? null : { _id: autoEmpId, user: repUserId, company: companyA, department: 'Sales' });
      }],
      [Counter, 'findByIdAndUpdate', async () => ({ seq: 99 })],
      [Employee, 'create', async (doc) => ({ _id: autoEmpId, ...doc })],
      [LeaveBalance, 'updateOne', async () => ({ acknowledged: true })],
      [User, 'find', () => makeChain([{ _id: repUserId, company: companyA }, { _id: adminCompanyUser._id, company: companyA }])],
      [Employee, 'find', () => makeChain([{ _id: autoEmpId, user: repUserId, company: companyA }])],
      [Company, 'findById', () => makeChain({ _id: companyA, securitySettings: {} })],
      [Lead, 'find', (q) => {
        capturedLeadQuery = q;
        return makeChain([]);
      }],
      [Employee, 'findOne', () => makeChain(null)],
      [Lead, 'countDocuments', async () => 0],
      [Lead, 'aggregate', async () => []],
      [DailyUpdate, 'find', (q) => {
        capturedDailyQueries.push(q);
        return makeChain([]);
      }],
      [DailyUpdate, 'countDocuments', async () => 0],
    ]);

    try {
      invalidateTenantCache(companyA);

      // 1. Sales rep without pre-existing Employee doc gets leads query with auto-provisioned ID & createdBy
      const leadRes = createMockRes();
      await leadController.getLeads({ user: repUser, query: { myLeads: 'true' } }, leadRes);
      assert.equal(leadRes.statusCode, 200);
      assert.equal(leadRes.body.success, true);
      const serializedLeadQuery = JSON.stringify(capturedLeadQuery);
      assert.ok(serializedLeadQuery.includes('"createdBy"'), 'getLeads must include createdBy fallback');
      assert.ok(serializedLeadQuery.includes(String(autoEmpId)), 'getLeads must include auto-provisioned Employee ID');
      assert.ok(serializedLeadQuery.includes(String(repUserId)), 'getLeads must include User ID');

      // 2. Employee daily updates parse YYYY-MM-DD consistently without 403 even before Employee doc existed
      const empDailyRes = createMockRes();
      await dailyUpdateController.getDailyUpdates({
        user: repUser,
        query: { date: '2026-12-03' },
      }, empDailyRes);
      assert.equal(empDailyRes.statusCode, 200);
      assert.equal(capturedDailyQueries[0].date.toISOString(), '2026-12-03T00:00:00.000Z');
      const serializedEmpDailyQuery = JSON.stringify(capturedDailyQueries[0]);
      assert.ok(serializedEmpDailyQuery.includes(String(autoEmpId)));
      assert.ok(serializedEmpDailyQuery.includes(String(repUserId)));

      // 3. IST crossover ISO timestamp normalizes to Dec 4 IST and scopes admin to company employees
      const adminDailyRes = createMockRes();
      await dailyUpdateController.getDailyUpdates({
        user: adminCompanyUser,
        query: { date: '2026-12-03T18:30:00.000Z' },
      }, adminDailyRes);
      assert.equal(adminDailyRes.statusCode, 200);
      assert.equal(capturedDailyQueries[1].date.toISOString(), '2026-12-04T00:00:00.000Z');
      assert.ok(JSON.stringify(capturedDailyQueries[1]).includes(String(autoEmpId)));
    } finally {
      restore();
    }
  });

  test('22. Active workspace allows employee portal with missing/empty DB plan and Task/Goal/Announcement scopes use valid fields', async (t) => {
    const app = express();
    let activeUser = null;
    app.use((req, _res, next) => {
      req.user = activeUser;
      next();
    });
    app.get('/employee-portal', checkModuleAccess('employee'), (_req, res) => res.json({ success: true }));

    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    t.after(() => server.close());
    const url = `http://127.0.0.1:${server.address().port}/employee-portal`;

    const empUserId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();
    const futureDate = new Date(Date.now() + 86400000);
    const pastDate = new Date(Date.now() - 86400000);

    // 1. Persisted company with missing/empty DB plan resolves starter modules and unlocks employee module
    const restorePlanStubs = stubMethods([
      [SubscriptionPlan, 'findOne', () => makeChain(null)],
      [SubscriptionPlan, 'findById', () => makeChain(null)],
    ]);

    try {
      const resolvedEmptyPlan = await resolveCompanyPlan({
        _id: companyA,
        subscription: { planSlug: 'legacy_custom', plan: { _id: new mongoose.Types.ObjectId(), allowedModules: [] } },
      });
      assert.ok(resolvedEmptyPlan.allowedModules.includes('employee'));

      // Explicit non-empty plan restriction stays untouched
      const explicitFinancePlan = await resolveCompanyPlan({
        _id: companyA,
        subscription: { plan: { allowedModules: ['finance'] } },
      });
      assert.deepEqual(explicitFinancePlan.allowedModules, ['finance']);

      // Employee with valid active/trial company & empty/null plan accesses employee portal
      activeUser = {
        _id: empUserId,
        role: 'sales_employee',
        company: {
          _id: companyA,
          subscription: { status: 'trial', trialEndsAt: futureDate, plan: null, planSlug: '' },
        },
      };
      assert.equal((await fetch(url)).status, 200);

      // Expired subscription still returns 403
      activeUser.company.subscription.trialEndsAt = pastDate;
      assert.equal((await fetch(url)).status, 403);
    } finally {
      restorePlanStubs();
    }

    // 2. taskController.getTasks + goal + announcement scope against their true fields (not bogus employee field on Task)
    let capturedTaskQuery = null;
    const restoreScopeStubs = stubMethods([
      [User, 'find', () => makeChain([{ _id: empUserId, company: companyA }])],
      [Employee, 'find', () => makeChain([{ _id: empId, user: empUserId, company: companyA }])],
      [Employee, 'findOne', () => makeChain({ _id: empId, user: empUserId, company: companyA, department: 'Sales' })],
      [Task, 'find', (q) => {
        capturedTaskQuery = q;
        return makeChain([]);
      }],
      [Task, 'countDocuments', async () => 0],
    ]);

    try {
      invalidateTenantCache(companyA);
      const taskRes = createMockRes();
      await taskController.getTasks({
        user: { _id: empUserId, role: 'employee', company: companyA },
        query: {},
      }, taskRes, (e) => { if (e) throw e; });

      assert.equal(taskRes.statusCode, 200);
      const taskQueryStr = JSON.stringify(capturedTaskQuery);
      assert.ok(taskQueryStr.includes('"assignedTo"'), 'Task query must scope assignedTo');
      assert.ok(!taskQueryStr.includes('"employee"'), 'Task query must NEVER add nonexistent employee field');

      const goalScope = await applyTenantScope({}, { _id: empUserId, role: 'employee', company: companyA }, 'goal');
      assert.ok(JSON.stringify(goalScope).includes('"assignedBy"'));

      const annScope = await applyTenantScope({}, { _id: empUserId, role: 'employee', company: companyA }, 'announcement');
      assert.ok(JSON.stringify(annScope).includes('"author"'));
    } finally {
      restoreScopeStubs();
    }
  });

  test('23. Quick Paste / Notes lead parser, previewTextLeads & importTextLeads handle Notepad, WhatsApp blocks, and Excel copy-paste cleanly', async () => {
    const repUserId = new mongoose.Types.ObjectId();
    const repEmpId = new mongoose.Types.ObjectId();

    // 1. Parser test across Notepad lines, date immunity, WhatsApp KV blocks & TSV spreadsheet paste
    const notepadParsed = leadImportController.parseLeadNotesText([
      '1. Rahul Sharma - 9876543210 - rahul@acmetech.in - Interested in ERP demo',
      'Priya Verma | +91 91234 56789 | Apex Traders | Budget ₹45000 | 2026-12-04',
      '9113681271',
      'Invalid line without contact info',
    ].join('\n'), { defaultSource: 'justdial', defaultStatus: 'contacted' });

    assert.equal(notepadParsed.length, 4);
    assert.equal(notepadParsed[0].data.name, 'Rahul Sharma');
    assert.equal(notepadParsed[0].data.phone, '9876543210');
    assert.equal(notepadParsed[0].data.email, 'rahul@acmetech.in');
    assert.equal(notepadParsed[0].data.source, 'justdial');
    assert.equal(notepadParsed[0].data.status, 'contacted');
    assert.ok(notepadParsed[0].data.notes.includes('Interested in ERP demo'));
    assert.equal(notepadParsed[1].data.phone, '+91 91234 56789');
    assert.equal(notepadParsed[1].data.company, 'Apex Traders');
    assert.equal(notepadParsed[1].data.value, 45000);
    assert.equal(notepadParsed[2].data.name, 'Lead (9113681271)');
    assert.equal(notepadParsed[2].data.phone, '9113681271');

    const kvParsed = leadImportController.parseLeadNotesText([
      'Name: Amit Kumar',
      'Phone: +91 99887 76655',
      'Company: Kumar Solutions',
      'Note: Call tomorrow at 4 PM',
      '',
      'Name: Neha Gupta',
      'Mobile: 9811122334',
      'Email: neha@test.in',
    ].join('\n'));
    assert.equal(kvParsed.length, 2);
    assert.equal(kvParsed[0].data.name, 'Amit Kumar');
    assert.equal(kvParsed[0].data.phone, '+91 99887 76655');
    assert.equal(kvParsed[0].data.company, 'Kumar Solutions');
    assert.equal(kvParsed[1].data.email, 'neha@test.in');

    const tsvParsed = leadImportController.parseLeadNotesText(
      'Full Name\tPhone\tEmail\nSuresh Rao\t9822011223\tsuresh@rao.co'
    );
    assert.equal(tsvParsed.length, 1);
    assert.equal(tsvParsed[0].data.name, 'Suresh Rao');
    assert.equal(tsvParsed[0].data.phone, '9822011223');

    // 2. previewTextLeads validates rows without DB writes
    const previewRes = createMockRes();
    await leadImportController.previewTextLeads({
      user: { _id: repUserId, role: 'sales_employee', company: companyA },
      body: {
        text: 'Rahul - 9876543210\nBad Line Only Name',
        source: 'referral',
      },
    }, previewRes, (e) => { if (e) throw e; });
    assert.equal(previewRes.statusCode, 200);
    assert.equal(previewRes.body.data.totalRows, 2);
    assert.equal(previewRes.body.data.validRows, 1);
    assert.equal(previewRes.body.data.invalidRows, 1);

    // 3. importTextLeads deduplicates in-batch, sets createdBy/assignedTo/tenantCompany & optional FollowUp
    const createdLeads = [];
    const createdFollowUps = [];
    const restore = stubMethods([
      [Company, 'findById', () => makeChain({ _id: companyA, subscription: { plan: { name: 'Pro', limits: { maxLeads: 10000 } } } })],
      [Lead, 'countDocuments', async () => 5],
      [Employee, 'findOne', () => makeChain({ _id: repEmpId, user: repUserId, company: companyA })],
      [Lead, 'exists', async () => false],
      [Lead, 'create', async (doc) => {
        const rec = { _id: new mongoose.Types.ObjectId(), ...doc };
        createdLeads.push(rec);
        return rec;
      }],
      [FollowUp, 'create', async (doc) => {
        createdFollowUps.push(doc);
        return { _id: new mongoose.Types.ObjectId(), ...doc };
      }],
    ]);

    try {
      const importRes = createMockRes();
      await leadImportController.importTextLeads({
        user: { _id: repUserId, name: 'KG', role: 'sales_employee', company: companyA },
        body: {
          text: [
            'Rahul Sharma - 9876543210 - Interested in CRM',
            'Rahul Sharma Duplicate - 9876543210',
            'Invalid text with no number',
          ].join('\n'),
          source: 'website',
          status: 'new',
          followUpDate: '2026-12-06',
        },
      }, importRes, (e) => { if (e) throw e; });

      assert.equal(importRes.statusCode, 200);
      assert.equal(importRes.body.data.success.length, 1);
      assert.equal(importRes.body.data.failed.length, 2);
      assert.equal(createdLeads.length, 1);
      assert.equal(String(createdLeads[0].createdBy), String(repUserId));
      assert.equal(String(createdLeads[0].assignedTo), String(repEmpId));
      assert.equal(String(createdLeads[0].tenantCompany), String(companyA));
      assert.equal(createdFollowUps.length, 1);
      assert.equal(String(createdFollowUps[0].company), String(companyA));
    } finally {
      restore();
    }
  });

  test('24. resolveCreatorCompanyId assigns Super Admin company on creation while brandingController blocks non-admin org creation', async () => {
    const superAdminId = new mongoose.Types.ObjectId();
    const superOrgId = new mongoose.Types.ObjectId();
    const salesUserId = new mongoose.Types.ObjectId();

    const restore = stubMethods([
      [Company, 'findOne', (q = {}) => makeChain(String(q.owner || '') === String(superAdminId) ? { _id: superOrgId, owner: superAdminId } : null)],
      [Employee, 'findOne', () => makeChain(null)],
      [User, 'findByIdAndUpdate', async () => ({})],
      [User, 'findById', () => makeChain({ _id: salesUserId, name: 'Prashant Kumar', role: 'sales_employee', company: null })],
      [Company, 'create', async () => {
        throw new Error('Company.create must not be called for non-admin branding updates');
      }],
    ]);

    try {
      invalidateTenantCache();

      // 1. super_admin keeps getTenantCompanyId === null for cross-tenant reads, but resolveCreatorCompanyId resolves Super Admin org
      assert.equal(await getTenantCompanyId({ _id: superAdminId, role: 'super_admin' }), null);
      assert.equal(await resolveCreatorCompanyId({ _id: superAdminId, role: 'super_admin' }), String(superOrgId));
      assert.equal(
        await resolveCreatorCompanyId({ _id: superAdminId, role: { slug: 'super_admin' }, company: { _id: superOrgId } }),
        String(superOrgId)
      );

      // 2. Non-admin employee calling updateBranding gets 403 instead of creating an accidental org
      const brandRes = createMockRes();
      await brandingController.updateBranding({
        user: { _id: salesUserId, role: 'sales_employee' },
        body: { tagline: 'Test' },
      }, brandRes);
      assert.equal(brandRes.statusCode, 403);
      assert.equal(brandRes.body.success, false);
    } finally {
      restore();
    }
  });

  test('25. Daily sales activity tracker & date/activity filters compute team scorecards and enforce rep isolation', async () => {
    const repAUserId = new mongoose.Types.ObjectId();
    const repAEmpId = new mongoose.Types.ObjectId();
    const repBUserId = new mongoose.Types.ObjectId();
    const repBEmpId = new mongoose.Types.ObjectId();
    const lead1Id = new mongoose.Types.ObjectId();
    const lead2Id = new mongoose.Types.ObjectId();

    const win = getIstTimestampRange('2026-12-05', '2026-12-05');
    assert.equal(win.winStart.toISOString(), '2026-12-04T18:30:00.000Z');
    assert.equal(win.winEnd.toISOString(), '2026-12-05T18:30:00.000Z');
    assert.equal(win.schedStart.toISOString(), '2026-12-05T00:00:00.000Z');

    const activeTime = new Date('2026-12-05T08:15:00.000Z'); // 1:45 PM IST on 2026-12-05
    const repAEmp = { _id: repAEmpId, user: { _id: repAUserId, name: 'Prashant Kumar' }, employeeId: 'RD26/SL/002', department: 'Sales', designation: 'Sales Head', company: companyA };
    const repBEmp = { _id: repBEmpId, user: { _id: repBUserId, name: 'Kajal Gola' }, employeeId: 'RH26/ND/MKT/0025', department: 'Sales', designation: 'BDE', company: companyA };

    let capturedLeadQuery = null;
    const restore = stubMethods([
      [Employee, 'find', () => makeChain([repAEmp, repBEmp])],
      [Employee, 'findOne', () => makeChain(repAEmp)],
      [User, 'find', () => makeChain([{ _id: repAUserId }, { _id: repBUserId }])],
      [Lead, 'find', (q) => {
        capturedLeadQuery = q;
        return makeChain([
          {
            _id: lead1Id,
            name: 'Rohan Mehta',
            phone: '9876543210',
            company: 'Mehta Infra',
            status: 'qualified',
            leadTemperature: 'hot',
            assignedTo: repAEmp,
            createdBy: repAUserId,
            createdAt: new Date('2026-12-01T09:00:00.000Z'),
            lastActivityDate: activeTime,
            notes: [
              {
                _id: new mongoose.Types.ObjectId(),
                content: '=SUM(1+1) Shared pricing deck on call',
                remarkType: 'call',
                outcome: 'interested',
                addedBy: { _id: repAUserId, name: 'Prashant Kumar' },
                addedByEmployeeName: 'Prashant Kumar',
                addedAt: activeTime,
              },
            ],
            communicationHistory: [],
          },
          {
            _id: lead2Id,
            name: 'Ananya Verma',
            phone: '9988776655',
            company: 'Verma Exports',
            status: 'contacted',
            leadTemperature: 'warm',
            assignedTo: repBEmp,
            createdBy: repBUserId,
            createdAt: new Date('2026-12-01T09:00:00.000Z'),
            lastActivityDate: activeTime,
            notes: [
              {
                _id: new mongoose.Types.ObjectId(),
                content: 'Sent brochure on WhatsApp',
                remarkType: 'whatsapp',
                outcome: 'callback',
                addedBy: { _id: repBUserId, name: 'Kajal Gola' },
                addedByEmployeeName: 'Kajal Gola',
                addedAt: activeTime,
              },
            ],
            communicationHistory: [],
          },
        ]);
      }],
      [FollowUp, 'find', () => makeChain([
        {
          _id: new mongoose.Types.ObjectId(),
          type: 'lead',
          relatedId: lead1Id,
          title: 'Follow-up: Rohan Mehta',
          status: 'completed',
          outcome: 'Scheduled demo',
          completedAt: activeTime,
          scheduledDate: win.schedStart,
          assignedTo: repAEmp,
          createdBy: { _id: repAUserId, name: 'Prashant Kumar' },
          createdAt: new Date('2026-12-04T09:00:00.000Z'),
          updatedAt: activeTime,
        },
      ])],
    ]);

    try {
      invalidateTenantCache(companyA);

      // 1. Super Admin view returns full team summary & both reps' timeline (admin is strictly personal now)
      const mgrRes = createMockRes();
      await dailyActivityController.getDailySalesActivity({
        user: { ...adminUser, role: 'super_admin' },
        query: { date: '2026-12-05' },
      }, mgrRes);
      assert.equal(mgrRes.statusCode, 200, JSON.stringify(mgrRes.body));
      assert.equal(mgrRes.body.data.summary.isPersonalView, false);
      assert.equal(mgrRes.body.data.summary.leadsTouched, 2);
      assert.equal(mgrRes.body.data.summary.remarksLogged, 2);
      assert.equal(mgrRes.body.data.summary.followUpsCompleted, 1);
      assert.equal(mgrRes.body.data.employeesSummary.length, 2);
      assert.equal(mgrRes.body.data.timeline.length, 3);

      // 2. Non-manager sales_employee cannot inspect another rep even by passing employeeId
      const repRes = createMockRes();
      await dailyActivityController.getDailySalesActivity({
        user: { _id: repAUserId, name: 'Prashant Kumar', role: 'sales_employee', company: companyA },
        query: { date: '2026-12-05', employeeId: String(repBEmpId) },
      }, repRes);
      assert.equal(repRes.statusCode, 200);
      assert.equal(repRes.body.data.summary.isPersonalView, true);
      assert.ok(repRes.body.data.timeline.every((item) => item.actorUserId === String(repAUserId)));

      // 3. CSV export formula-escapes leading '=' in remark content
      const csvRes = {
        ...createMockRes(),
        headers: {},
        setHeader(k, v) { this.headers[k] = v; },
        send(payload) { this.body = payload; return this; },
      };
      await dailyActivityController.exportDailySalesActivityCsv({
        user: { ...adminUser, role: 'super_admin' },
        query: { date: '2026-12-05' },
      }, csvRes);
      assert.equal(csvRes.statusCode, 200);
      assert.ok(csvRes.body.includes('"\'=SUM(1+1) Shared pricing deck on call"'));

      // 4. Lead query supports activity date filter & changeStatus logs status_change note
      Lead.find = (q) => {
        capturedLeadQuery = q;
        return makeChain([]);
      };
      Lead.countDocuments = async () => 0;
      Lead.aggregate = async () => [];
      const listRes = createMockRes();
      await leadController.getLeads({
        user: adminUser,
        query: { dateField: 'activity', dateFrom: '2026-12-05', dateTo: '2026-12-05' },
      }, listRes);
      assert.equal(listRes.statusCode, 200);
      assert.ok(JSON.stringify(capturedLeadQuery).includes('notes.addedAt'));

      let statusUpdatePayload = null;
      Lead.findOneAndUpdate = (_q, update) => {
        statusUpdatePayload = update;
        return Promise.resolve({ _id: lead1Id, status: 'qualified' });
      };
      const statusRes = createMockRes();
      const restoreCompanyFindById = Company.findById;
      Company.findById = () => makeChain({ _id: companyA, securitySettings: {} });
      await leadController.changeStatus({
        user: { _id: repAUserId, name: 'Prashant Kumar', role: 'sales_employee', company: companyA },
        params: { id: String(lead1Id) },
        body: { status: 'qualified' },
      }, statusRes);
      Company.findById = restoreCompanyFindById;
      assert.equal(statusRes.statusCode, 200);
      assert.equal(statusUpdatePayload.$set.status, 'qualified');
      assert.ok(statusUpdatePayload.$set.lastActivityDate instanceof Date);
      assert.equal(statusUpdatePayload.$push.notes.remarkType, 'status_change');
    } finally {
      restore();
    }
  });

  test('26. Sales deal filters/stages, segment tenant rules, policy document center, onboarding checklist & employee task updates work properly', async () => {
    const companyA = new mongoose.Types.ObjectId();
    const userId = new mongoose.Types.ObjectId();
    const empId = new mongoose.Types.ObjectId();
    const adminUser = { _id: userId, role: 'admin', company: companyA, name: 'Admin User' };

    const makeChain = (val) => {
      const chain = {
        populate: () => chain,
        select: () => chain,
        sort: () => chain,
        skip: () => chain,
        limit: () => chain,
        lean: async () => val,
        then: (resolve, reject) => Promise.resolve(val).then(resolve, reject),
      };
      return chain;
    };

    const patches = [];
    const patch = (obj, key, fn) => {
      const orig = obj[key];
      obj[key] = fn;
      patches.push(() => { obj[key] = orig; });
    };

    try {
      invalidateTenantCache(companyA);
      let capturedDealQuery = null;
      let capturedStageUpdate = null;

      patch(Company, 'findById', () => makeChain({
        _id: companyA,
        name: 'Radhix Org',
        isActive: true,
        subscription: { status: 'active', planSlug: 'enterprise' },
      }));
      patch(User, 'find', () => makeChain([{ _id: userId }]));
      patch(Employee, 'find', () => makeChain([{ _id: empId, user: userId, company: companyA, department: 'Sales', employeeId: 'EMP-1' }]));
      patch(Employee, 'findOne', () => makeChain({ _id: empId, user: userId, company: companyA, department: 'Sales', employeeId: 'EMP-1' }));
      patch(Client, 'find', () => makeChain([]));
      patch(Client, 'create', async (doc) => ({ _id: new mongoose.Types.ObjectId(), ...doc }));
      patch(Deal, 'find', (q) => {
        capturedDealQuery = q;
        return makeChain([]);
      });
      patch(Deal, 'countDocuments', async () => 0);
      patch(Deal, 'aggregate', async () => []);
      patch(Deal, 'findOneAndUpdate', (_q, update) => {
        capturedStageUpdate = update;
        return makeChain({
          _id: new mongoose.Types.ObjectId(),
          title: 'Test Deal',
          stage: update.stage,
          status: update.status,
          save: async function save() { return this; },
        });
      });
      patch(Deal, 'findById', (id) => makeChain({
        _id: id,
        title: 'Test Deal',
        stage: capturedStageUpdate?.stage || 'closed-won',
        status: capturedStageUpdate?.status || 'won',
      }));

      // 1. dealController handles owner=unassigned without CastError & changeStage syncs won status (super_admin only)
      const dealsRes = createMockRes();
      await salesDealController.getDeals({
        user: { ...adminUser, role: 'super_admin' },
        query: { owner: 'unassigned' },
      }, dealsRes);
      assert.equal(dealsRes.statusCode, 200);
      assert.ok(JSON.stringify(capturedDealQuery).includes('"assignedTo":null'));

      const stageRes = createMockRes();
      await salesDealController.changeStage({
        user: adminUser,
        params: { id: String(new mongoose.Types.ObjectId()) },
        body: { stage: 'closed-won' },
      }, stageRes);
      assert.equal(stageRes.statusCode, 200);
      assert.equal(capturedStageUpdate.status, 'won');

      // 2. segmentController resolves dynamic array rules within tenant scope
      const segId = new mongoose.Types.ObjectId();
      let capturedLeadRuleQuery = null;
      patch(Segment, 'findOne', () => makeChain({
        _id: segId,
        type: 'dynamic',
        company: companyA,
        rules: [{ field: 'industry', operator: 'equals', value: 'IT' }],
      }));
      patch(Contact, 'find', () => makeChain([]));
      patch(Lead, 'find', (q) => {
        capturedLeadRuleQuery = q;
        return makeChain([{ _id: new mongoose.Types.ObjectId(), industry: 'IT' }]);
      });

      const segRes = createMockRes();
      await segmentController.resolveSegmentMembers({
        user: adminUser,
        params: { id: String(segId) },
      }, segRes);
      assert.equal(segRes.statusCode, 200);
      assert.equal(segRes.body.data.totalMembers, 1);
      assert.ok(JSON.stringify(capturedLeadRuleQuery).includes('"industry":"IT"'));

      // 3. policyController getDocumentCenter groups policies by category
      patch(Policy, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), title: 'Leave Policy', category: 'HR', status: 'published' },
        { _id: new mongoose.Types.ObjectId(), title: 'IT Security', category: 'IT', status: 'published' },
      ]));
      const docCenterRes = createMockRes();
      await policyController.getDocumentCenter({ user: adminUser, query: {} }, docCenterRes);
      assert.equal(docCenterRes.statusCode, 200);
      assert.ok(Array.isArray(docCenterRes.body.data.HR));
      assert.equal(docCenterRes.body.data.HR.length, 1);
      assert.equal(docCenterRes.body.data.IT[0].title, 'IT Security');

      // 4. onboardingController getNewHireChecklist returns { employee, tasks, progress }
      patch(OnboardingTask, 'find', () => makeChain([
        { _id: new mongoose.Types.ObjectId(), title: 'Setup Laptop', status: 'completed' },
        { _id: new mongoose.Types.ObjectId(), title: 'Sign NDA', status: 'pending' },
      ]));
      const checklistRes = createMockRes();
      await onboardingController.getNewHireChecklist({
        user: adminUser,
        params: { employeeId: String(empId) },
      }, checklistRes);
      assert.equal(checklistRes.statusCode, 200);
      assert.equal(checklistRes.body.data.employee._id.toString(), String(empId));
      assert.equal(checklistRes.body.data.progress.total, 2);
      assert.equal(checklistRes.body.data.progress.completed, 1);
      assert.equal(checklistRes.body.data.progress.percentage, 50);

      // 5. taskController updateTask supports *_employee roles safely
      const taskId = new mongoose.Types.ObjectId();
      const salesEmpUser = { _id: userId, role: 'sales_employee', company: companyA, name: 'Rep' };
      let savedStatus = '';
      patch(Task, 'findOne', () => Promise.resolve({
        _id: taskId,
        assignedTo: empId,
        createdBy: new mongoose.Types.ObjectId(),
        status: 'approved_by_admin',
        save: async function saveMock() { savedStatus = this.status; return this; },
        populate: async function popMock() { return this; },
      }));
      const taskRes = createMockRes();
      await taskController.updateTask({
        user: salesEmpUser,
        params: { id: String(taskId) },
        body: { status: 'completed' },
      }, taskRes);
      assert.equal(taskRes.statusCode, 200);
      assert.equal(savedStatus, 'completed');

      // 6. activityController createActivity accepts standalone calendar events without relatedTo
      let createdActivityPayload = null;
      patch(Activity, 'create', async (doc) => {
        createdActivityPayload = doc;
        return { _id: new mongoose.Types.ObjectId(), ...doc };
      });
      patch(Activity, 'findById', () => makeChain({ _id: new mongoose.Types.ObjectId(), subject: 'Team Sync', type: 'meeting' }));
      const calRes = createMockRes();
      await activityController.createActivity({
        user: adminUser,
        body: { type: 'meeting', subject: 'Team Sync', scheduledAt: new Date().toISOString() },
      }, calRes);
      assert.equal(calRes.statusCode, 201);
      assert.equal(createdActivityPayload.relatedTo, undefined);
      assert.equal(String(createdActivityPayload.assignedTo), String(empId));
    } finally {
      while (patches.length) patches.pop()();
    }
  });

  test('27. SaaS secretCipher, API key quota gating, invite seat enforcement, SaaS MRR analytics & signup validation', async () => {
    const { encryptSecret, decryptSecret } = require('../utils/secretCipher');
    const integrationController = require('../controllers/integrationController');
    const subscriptionController = require('../controllers/subscriptionController');
    const inviteController = require('../controllers/inviteController');
    const authService = require('../services/authService');
    const Company = require('../models/Company');
    const SubscriptionPlan = require('../models/SubscriptionPlan');
    const SubscriptionPayment = require('../models/SubscriptionPayment');
    const User = require('../models/User');
    const Employee = require('../models/Employee');
    const TeamInvite = require('../models/TeamInvite');
    const Lead = require('../models/Lead');

    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-saas-jwt-secret-key-2026';

    const patches = [];
    const patch = (obj, prop, impl) => {
      const orig = obj[prop];
      obj[prop] = impl;
      patches.push(() => { obj[prop] = orig; });
    };

    try {
      // 1. AES-256-GCM secretCipher encrypt/decrypt + tamper rejection
      const encrypted = encryptSecret('SmtpPass#2026');
      assert.ok(encrypted.includes(':'));
      assert.notEqual(encrypted, 'SmtpPass#2026');
      assert.equal(decryptSecret(encrypted), 'SmtpPass#2026');
      assert.equal(decryptSecret(`${encrypted}tamper`), '');
      const flippedHex = encrypted.slice(0, -2) + (encrypted.endsWith('00') ? 'ff' : '00');
      assert.equal(decryptSecret(flippedHex), '');

      // 2. receivePublicApiLead rejects missing key, expired subscription, and exceeded lead quota
      const missingRes = createMockRes();
      await integrationController.receivePublicApiLead({ get: () => '', body: {} }, missingRes);
      assert.equal(missingRes.statusCode, 401);

      const companyId = new mongoose.Types.ObjectId();
      const expiredCompany = {
        _id: companyId,
        subscription: { status: 'expired', planSlug: 'starter' },
      };
      patch(Company, 'findOne', () => ({
        populate: async () => expiredCompany,
      }));
      const expiredRes = createMockRes();
      await integrationController.receivePublicApiLead(
        { get: (h) => (h.toLowerCase() === 'x-api-key' ? 'rk_live_testkey123' : ''), body: { name: 'Lead A' } },
        expiredRes
      );
      assert.equal(expiredRes.statusCode, 403);
      assert.match(expiredRes.body.message, /inactive or expired/i);

      const quotaCompany = {
        _id: companyId,
        subscription: {
          status: 'active',
          planSlug: 'starter',
          currentPeriodEnd: new Date(Date.now() + 86400000),
          plan: { slug: 'starter', limits: { maxLeads: 5 } },
        },
      };
      patch(Company, 'findOne', () => ({
        populate: async () => quotaCompany,
      }));
      patch(User, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
      patch(Employee, 'find', () => ({ select: () => ({ lean: async () => [] }) }));
      patch(Lead, 'countDocuments', async () => 5);
      const quotaRes = createMockRes();
      await integrationController.receivePublicApiLead(
        { get: (h) => (h.toLowerCase() === 'x-api-key' ? 'rk_live_testkey123' : ''), body: { name: 'Lead B' } },
        quotaRes
      );
      assert.equal(quotaRes.statusCode, 403);
      assert.match(quotaRes.body.message, /Lead limit reached/i);

      // 3. createInvite enforces maxEmployees across existing staff + pending invites
      patch(User, 'findOne', () => ({ lean: async () => null }));
      patch(Company, 'findById', () => ({
        populate: async () => ({
          _id: companyId,
          subscription: { planSlug: 'starter', plan: { name: 'Starter Plan', limits: { maxEmployees: 5 } } },
        }),
      }));
      patch(Employee, 'countDocuments', async () => 3);
      patch(TeamInvite, 'countDocuments', async () => 2);
      const inviteRes = createMockRes();
      await inviteController.createInvite(
        {
          user: { _id: new mongoose.Types.ObjectId(), role: 'admin', company: companyId },
          body: { email: 'newhire@example.com', name: 'New Hire', roleSlug: 'sales_employee' },
          get: () => 'http://localhost:5173',
          protocol: 'http',
        },
        inviteRes
      );
      assert.equal(inviteRes.statusCode, 403);
      assert.match(inviteRes.body.message, /Seat Quota Reached/i);

      // 4. getSaasAnalytics computes real MRR, ARR, and collected revenue cleanly
      patch(Company, 'find', () => ({
        select: () => ({
          lean: async () => [
            {
              name: 'Co Monthly',
              subscription: { status: 'active', planSlug: 'pro', billingCycle: 'monthly', currentPeriodEnd: new Date(Date.now() + 86400000) },
            },
            {
              name: 'Co Yearly',
              subscription: { status: 'active', planSlug: 'enterprise', billingCycle: 'yearly', currentPeriodEnd: new Date(Date.now() + 86400000) },
            },
            {
              name: 'Co Trial',
              subscription: { status: 'trial', planSlug: 'starter', trialEndsAt: new Date(Date.now() + 86400000 * 2) },
            },
            {
              name: 'Co Expired',
              subscription: { status: 'expired', planSlug: 'starter', currentPeriodEnd: new Date(Date.now() - 86400000) },
            },
          ],
        }),
      }));
      patch(SubscriptionPlan, 'find', () => ({
        lean: async () => [
          { slug: 'starter', priceMonthly: 999, priceYearly: 9990 },
          { slug: 'pro', priceMonthly: 2999, priceYearly: 29990 },
          { slug: 'enterprise', priceMonthly: 7999, priceYearly: 79990 },
        ],
      }));
      patch(SubscriptionPayment, 'find', () => ({
        select: () => ({
          lean: async () => [
            { amountPaise: 299900, paidAt: new Date() },
            { amountPaise: 7999000, paidAt: new Date() },
          ],
        }),
      }));
      const analyticsRes = createMockRes();
      await subscriptionController.getSaasAnalytics({ user: { role: 'super_admin' } }, analyticsRes);
      assert.equal(analyticsRes.statusCode, 200);
      assert.equal(analyticsRes.body.data.totalTenants, 4);
      assert.equal(analyticsRes.body.data.activePaidCount, 2);
      assert.equal(analyticsRes.body.data.trialCount, 1);
      assert.equal(analyticsRes.body.data.expiredOrSuspendedCount, 1);
      assert.equal(analyticsRes.body.data.estimatedMRR, Math.round(2999 + 79990 / 12));
      assert.equal(analyticsRes.body.data.totalCollectedRevenue, 82989);

      // 5. signupWorkspace input validation rejects short password & existing email
      await assert.rejects(
        () => authService.signupWorkspace({ companyName: 'Test', ownerName: 'Dev', email: 'a@b.com', password: '123' }),
        /at least 6 characters/i
      );
      patch(User, 'findOne', async () => ({ _id: new mongoose.Types.ObjectId(), email: 'dup@company.com' }));
      await assert.rejects(
        () => authService.signupWorkspace({ companyName: 'Test Co', ownerName: 'Dev', email: 'dup@company.com', password: 'Password@123' }),
        /already exists/i
      );
    } finally {
      while (patches.length) patches.pop()();
    }
  });

  test('28. Promo coupon discount engine, subscription expiry reminder cron, and signup email OTP verification', async () => {
    const crypto = require('crypto');
    const subscriptionController = require('../controllers/subscriptionController');
    const { resolveReminderMilestone, processSubscriptionReminders } = require('../jobs/subscriptionReminders');
    const authService = require('../services/authService');

    // 1. Promo coupon calculation (percent, cap, flat, min ₹1 floor, expired rejection)
    const pctResult = subscriptionController.computeCouponDiscount({
      coupon: { code: 'LAUNCH20', isActive: true, discountType: 'percent', discountValue: 20, maxDiscountAmount: 500, applicablePlans: ['pro'] },
      planSlug: 'pro',
      originalAmount: 2999,
    });
    assert.equal(pctResult.valid, true);
    assert.equal(pctResult.discountAmount, 500);
    assert.equal(pctResult.finalAmount, 2499);

    const flatClampResult = subscriptionController.computeCouponDiscount({
      coupon: { code: 'MEGA5000', isActive: true, discountType: 'flat', discountValue: 5000, applicablePlans: ['all'] },
      planSlug: 'starter',
      originalAmount: 999,
    });
    assert.equal(flatClampResult.valid, true);
    assert.equal(flatClampResult.finalAmount, 1);

    const expiredCoupon = subscriptionController.computeCouponDiscount({
      coupon: { code: 'OLD', isActive: true, discountType: 'percent', discountValue: 10, validUntil: new Date(Date.now() - 10000) },
      planSlug: 'pro',
      originalAmount: 2999,
    });
    assert.equal(expiredCoupon.valid, false);

    // 2. Trial / renewal reminder milestones & automated expiration transition
    const now = new Date('2026-12-16T10:00:00Z');
    assert.equal(
      resolveReminderMilestone({ status: 'trial', trialEndsAt: new Date(now.getTime() + 2 * 86400000) }, now)?.milestone,
      'trial_3d'
    );
    assert.equal(
      resolveReminderMilestone({ status: 'trial', trialEndsAt: new Date(now.getTime() + 12 * 3600 * 1000) }, now)?.milestone,
      'trial_1d'
    );
    assert.equal(
      resolveReminderMilestone({ status: 'trial', trialEndsAt: new Date(now.getTime() - 1000) }, now)?.shouldExpire,
      true
    );

    let savedExpiredCompany = null;
    const notificationsCreated = [];
    const emailsSent = [];
    const ownerId = new mongoose.Types.ObjectId();
    const mockCompanyDoc = {
      _id: new mongoose.Types.ObjectId(),
      name: 'Expire Test Co',
      email: 'owner@expire.test',
      owner: { _id: ownerId, name: 'Owner', email: 'owner@expire.test' },
      subscription: {
        planSlug: 'pro',
        status: 'trial',
        trialEndsAt: new Date(now.getTime() - 60000),
        lastReminderType: '',
      },
      save: async function saveMock() { savedExpiredCompany = this; return this; },
    };

    const stats = await processSubscriptionReminders({
      now,
      CompanyModel: { find: () => ({ populate: async () => [mockCompanyDoc] }) },
      NotificationModel: { create: async (doc) => { notificationsCreated.push(doc); } },
      sendEmailFn: async (mail) => { emailsSent.push(mail); },
    });
    assert.equal(stats.expired, 1);
    assert.equal(stats.notified, 1);
    assert.equal(savedExpiredCompany.subscription.status, 'expired');
    assert.equal(savedExpiredCompany.subscription.lastReminderType, 'expired');
    assert.equal(notificationsCreated.length, 1);
    assert.equal(emailsSent.length, 1);

    // Re-running same milestone should not spam duplicate notifications/emails
    const secondStats = await processSubscriptionReminders({
      now,
      CompanyModel: { find: () => ({ populate: async () => [mockCompanyDoc] }) },
      NotificationModel: { create: async (doc) => { notificationsCreated.push(doc); } },
      sendEmailFn: async (mail) => { emailsSent.push(mail); },
    });
    assert.equal(secondStats.notified, 0);
    assert.equal(emailsSent.length, 1);

    // 3. Signup Email OTP verification: invalid attempt increments counter, valid code deletes record
    const otpCode = '482913';
    const otpHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    let deletedOtp = false;
    const mockOtpRecord = {
      _id: new mongoose.Types.ObjectId(),
      email: 'founder@newco.com',
      otpHash,
      attempts: 0,
      expiresAt: new Date(Date.now() + 300000),
      save: async function saveOtp() { return this; },
    };
    const fakeOtpModel = {
      findOne: async () => mockOtpRecord,
      deleteOne: async () => { deletedOtp = true; },
    };

    await assert.rejects(
      () => authService.verifySignupOtpCode({ email: 'founder@newco.com', otp: '111111', EmailOtpModel: fakeOtpModel }),
      /Incorrect verification code/i
    );
    assert.equal(mockOtpRecord.attempts, 1);

    const verified = await authService.verifySignupOtpCode({
      email: 'founder@newco.com',
      otp: otpCode,
      EmailOtpModel: fakeOtpModel,
    });
    assert.equal(verified, true);
    assert.equal(deletedOtp, true);
  });

  test('29. Performance router mounts DELETE /goals/:id and PUT /reviews/:id with validation', async () => {
    const perfRouter = require('../routes/performance');
    const perfController = require('../controllers/performanceController');

    const routeMethods = new Map();
    perfRouter.stack.forEach((layer) => {
      if (layer.route?.path) {
        const methods = Object.keys(layer.route.methods || {});
        const existing = routeMethods.get(layer.route.path) || [];
        routeMethods.set(layer.route.path, [...existing, ...methods]);
      }
    });

    assert.ok(routeMethods.get('/goals/:id')?.includes('delete'), 'DELETE /goals/:id should be registered');
    assert.ok(routeMethods.get('/reviews/:id')?.includes('put'), 'PUT /reviews/:id should be registered');

    const res = {
      statusCode: 200,
      payload: null,
      status(code) { this.statusCode = code; return this; },
      json(body) { this.payload = body; return this; },
    };
    await perfController.deleteGoal(
      { params: { id: 'not-an-object-id' }, user: { role: 'super_admin' } },
      res
    );
    assert.equal(res.statusCode, 400);
    assert.equal(res.payload?.success, false);
  });
});
