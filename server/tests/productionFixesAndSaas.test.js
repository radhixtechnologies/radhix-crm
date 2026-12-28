const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { sanitizeCustomFields } = require('../utils/customFieldSanitizer');
const { isWorkingDay, addBusinessMinutes } = require('../utils/businessHours');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Client = require('../models/Client');

test('sanitizeCustomFields strips prototype pollution, $ operators, and keeps valid typed values', () => {
  const input = JSON.parse('{"plot_size":"1200 sqft","budget":450000,"active":true,"$where":"bad","a.b":"bad","__proto__":{"polluted":1},"constructor":"evil"}');
  const out = sanitizeCustomFields(input);
  assert.equal(out.plot_size, '1200 sqft');
  assert.equal(out.budget, 450000);
  assert.equal(out.active, true);
  assert.equal(Object.prototype.hasOwnProperty.call(out, '$where'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(out, 'a.b'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(out, 'constructor'), false);
  assert.equal(({}).polluted, undefined);
});

test('businessHours skips Sundays, holidays, and after-hours windows accurately', () => {
  // Saturday 2026-12-26 18:30 IST = 13:00 UTC
  const satEvening = new Date('2026-12-26T13:00:00.000Z');
  const sunday = new Date('2026-12-27T06:00:00.000Z');
  const monday = new Date('2026-12-28T06:00:00.000Z');
  assert.equal(isWorkingDay(sunday), false);
  assert.equal(isWorkingDay(monday, { holidays: ['2026-12-28'] }), false);

  // Adding 60 mins from Sat 18:30 IST (30 mins left until 19:00) skips Sunday -> Mon 10:00 IST (04:30 UTC)
  const due = addBusinessMinutes(satEvening, 60);
  assert.equal(due.toISOString(), '2026-12-28T04:30:00.000Z');

  // With Monday as holiday -> Tue 10:00 IST (04:30 UTC)
  const dueAfterHoliday = addBusinessMinutes(satEvening, 60, { holidays: ['2026-12-28'] });
  assert.equal(dueAfterHoliday.toISOString(), '2026-12-29T04:30:00.000Z');
});

test('Lead, Deal, and Client schemas expose customFields Mixed field', () => {
  assert.ok(Lead.schema.path('customFields'), 'Lead.customFields missing');
  assert.ok(Deal.schema.path('customFields'), 'Deal.customFields missing');
  assert.ok(Client.schema.path('customFields'), 'Client.customFields missing');
});

test('real-estate hardcoded defaults are removed from tenant onboarding and impersonation', () => {
  const subCtrl = fs.readFileSync(path.join(__dirname, '../controllers/subscriptionController.js'), 'utf8');
  const subPage = fs.readFileSync(path.join(__dirname, '../../client/src/pages/subscription/MySubscription.jsx'), 'utf8');
  assert.equal(subCtrl.includes("industry = 'real-estate'"), false, 'Backend must default industry to general');
  assert.equal(subPage.includes("industry: 'real-estate'"), false, 'Frontend onboardForm must default industry to general');
  assert.equal(subPage.includes("|| 'real-estate'"), false, 'Frontend fallbacks must not default to real-estate');
});

test('signup demo seed uses Lead.notes array subdocument format and tracks referrals', () => {
  const authSvc = fs.readFileSync(path.join(__dirname, '../services/authService.js'), 'utf8');
  assert.match(authSvc, /notes:\s*\[\{\s*content:\s*'\[Sample Demo Lead\]/);
  assert.match(authSvc, /ReferralCode/);
});
