const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  isValidPhone,
  getPhoneValidationError,
  validateNonNegativeNumber,
  validateQuotationPayload,
  nextAtomicPrefixedNumber,
  friendlyDbError,
} = require('../utils/validators');
const Counter = require('../models/Counter');
const leaveBalanceService = require('../services/leaveBalanceService');
const leaveBalanceRepository = require('../repositories/leaveBalanceRepository');
const LeaveBalance = require('../models/LeaveBalance');

test('phone validation rejects abc and short strings, accepts 10-digit and +91 formats', () => {
  assert.equal(isValidPhone('abc'), false);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidPhone('9876543210'), true);
  assert.equal(isValidPhone('+91 98765 43210'), true);
  assert.equal(isValidPhone('', { required: false }), true);
  assert.equal(isValidPhone('', { required: true }), false);
  assert.match(getPhoneValidationError('abc'), /only contain digits/i);
});

test('quotation validation blocks negative qty/rate, discount > 100%, fixed > subtotal, and tax > 100%', () => {
  assert.match(validateQuotationPayload({ items: [{ quantity: -1, unitPrice: 100 }] }), /greater than 0/i);
  assert.match(validateQuotationPayload({ items: [{ quantity: 1, unitPrice: -50 }] }), /cannot be negative/i);
  assert.match(validateQuotationPayload({ items: [{ quantity: 1, unitPrice: 100, discount: 120 }] }), /cannot exceed 100/i);
  assert.match(validateQuotationPayload({ items: [{ quantity: 1, unitPrice: 100 }], discountType: 'percentage', discountValue: 105 }), /cannot exceed 100/i);
  assert.match(validateQuotationPayload({ items: [{ quantity: 1, unitPrice: 100 }], discountType: 'fixed', discountValue: 200 }), /cannot exceed the subtotal/i);
  assert.match(validateQuotationPayload({ items: [{ quantity: 1, unitPrice: 100 }], taxRate: 150 }), /cannot exceed 100/i);
  assert.equal(validateQuotationPayload({ items: [{ quantity: 2, unitPrice: 500, discount: 10 }], discountType: 'percentage', discountValue: 5, taxRate: 18 }), null);
  assert.match(validateNonNegativeNumber(-10, 'Deal value'), /cannot be negative/i);
});

test('friendlyDbError hides raw Mongo duplicate key errors', () => {
  const mapped = friendlyDbError({ code: 11000, message: 'E11000 duplicate key error collection: crm.quotations index: quotationNumber_1 dup key: { quotationNumber: "QUO-000001" }', keyPattern: { quotationNumber: 1 } });
  assert.equal(mapped.statusCode, 409);
  assert.doesNotMatch(mapped.message, /E11000|index:|dup key/i);
  assert.match(mapped.message, /already exists/i);
});

test('nextAtomicPrefixedNumber uses Counter and advances past max existing suffix', async () => {
  const origUpdateOne = Counter.updateOne;
  const origFindByIdAndUpdate = Counter.findByIdAndUpdate;
  let capturedMax = null;

  Counter.updateOne = async (_filter, update) => {
    capturedMax = update?.$max?.seq;
    return { acknowledged: true };
  };
  Counter.findByIdAndUpdate = () => ({
    lean: async () => ({ seq: 6 }),
  });

  const FakeModel = {
    find: () => ({
      select: () => ({
        lean: async () => [{ quotationNumber: 'QUO-000001' }, { quotationNumber: 'QUO-000005' }],
      }),
    }),
  };

  try {
    const next = await nextAtomicPrefixedNumber(FakeModel, 'quotationNumber', 'QUO', { tenantCompany: 'c1' }, 'c1');
    assert.equal(capturedMax, 5);
    assert.equal(next, 'QUO-000006');
  } finally {
    Counter.updateOne = origUpdateOne;
    Counter.findByIdAndUpdate = origFindByIdAndUpdate;
  }
});

test('leaveBalanceService.deductLeave unwraps populated Employee objects', async () => {
  const origGetBalance = leaveBalanceRepository.getBalance;
  const origUpdateLeaveType = leaveBalanceRepository.updateLeaveType;
  const origFindOneAndUpdate = LeaveBalance.findOneAndUpdate;
  let capturedEmpId = null;

  leaveBalanceRepository.getBalance = async (empId) => {
    capturedEmpId = empId;
    return { balances: { casual: { total: 12, used: 1, pending: 2, available: 9 } } };
  };
  leaveBalanceRepository.updateLeaveType = async () => ({});
  LeaveBalance.findOneAndUpdate = async () => ({});

  try {
    const populatedEmp = { _id: '507f1f77bcf86cd799439011', toString: () => '{ employeeId: "EMP001" }' };
    const res = await leaveBalanceService.deductLeave(populatedEmp, 'casual', 2, 2026);
    assert.equal(res.success, true);
    assert.equal(capturedEmpId, '507f1f77bcf86cd799439011');
  } finally {
    leaveBalanceRepository.getBalance = origGetBalance;
    leaveBalanceRepository.updateLeaveType = origUpdateLeaveType;
    LeaveBalance.findOneAndUpdate = origFindOneAndUpdate;
  }
});

test('static guards: routing, followUpSync future guard, temp password removal, AI phone check', () => {
  const appSrc = fs.readFileSync(path.resolve(__dirname, '../../client/src/App.jsx'), 'utf8');
  assert.ok(appSrc.indexOf('path="/employees/projects"') < appSrc.indexOf('path="/employees/:id"'));
  assert.ok(appSrc.indexOf('path="/employees/announcements"') < appSrc.indexOf('path="/employees/:id"'));

  const empRouteSrc = fs.readFileSync(path.resolve(__dirname, '../routes/employees.js'), 'utf8');
  assert.ok(empRouteSrc.indexOf("router.get('/projects'") < empRouteSrc.lastIndexOf("router.get('/:id'"));
  assert.ok(empRouteSrc.indexOf("router.get('/announcements'") < empRouteSrc.lastIndexOf("router.get('/:id'"));

  const fuSyncSrc = fs.readFileSync(path.resolve(__dirname, '../utils/followUpSync.js'), 'utf8');
  assert.match(fuSyncSrc, /scheduledDate:\s*\{\s*\$lt:\s*todayEnd\s*\}/);

  const empSvcSrc = fs.readFileSync(path.resolve(__dirname, '../services/employeeService.js'), 'utf8');
  assert.doesNotMatch(empSvcSrc, /response\.generatedPassword\s*=/);
  assert.match(empSvcSrc, /mustChangePassword:\s*autoGenerated/);

  const aiSrc = fs.readFileSync(path.resolve(__dirname, '../../client/src/utils/aiCopilot.js'), 'utf8');
  assert.match(aiSrc, /isValidPhone\(lead\.phone\)/);
  assert.match(aiSrc, /Array\.isArray\(lead\.notes\)\s*\?\s*lead\.notes\.length\s*>\s*0/);
});
