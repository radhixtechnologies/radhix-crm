const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  parseMetaFormFields,
  parseBudgetValueInr,
  extractMetaFieldsFromNotes,
} = require('../utils/metaFormParser');
const Lead = require('../models/Lead');
const metaCtrl = require('../controllers/metaLeadWebhookController');
const leadIntake = require('../utils/leadIntake');

test('parseBudgetValueInr parses INR ranges, below thresholds, lakhs, and undecided answers', () => {
  assert.equal(parseBudgetValueInr('₹10,000 - ₹25,000'), 25000);
  assert.equal(parseBudgetValueInr('below_₹10,000'), 10000);
  assert.equal(parseBudgetValueInr('₹50,000 - ₹1,00,000'), 100000);
  assert.equal(parseBudgetValueInr('2 lakh'), 200000);
  assert.equal(parseBudgetValueInr('not_decided_yet'), 0);
  assert.equal(parseBudgetValueInr(''), 0);
});

test('parseMetaFormFields maps all Meta Instant Form spreadsheet columns cleanly', () => {
  const parsed = parseMetaFormFields([
    { name: 'which_service_are_you_interested_in?', values: ['custom_software_development'] },
    { name: 'what_is_your_estimated_budget?', values: ['₹10,000_-_₹25,000'] },
    { name: 'when_do_you_want_to_start?', values: ['immediately'] },
    { name: 'tell_us_about_your_project', values: ['Diagnostic Centre'] },
    { name: 'full_name', values: ['A. Kumar'] },
    { name: 'phone_number', values: ['+919797837206'] },
    { name: 'email', values: ['test@example.com'] },
  ]);

  assert.equal(parsed.service, 'Custom Software Development');
  assert.equal(parsed.budgetRange, '₹10,000 – ₹25,000');
  assert.equal(parsed.value, 25000);
  assert.equal(parsed.timeline, 'Immediately');
  assert.equal(parsed.leadTemperature, 'hot');
  assert.equal(parsed.projectDetails, 'Diagnostic Centre');
  assert.equal(parsed.formAnswers.length, 4);
});

test('parseMetaFormFields uppercases CRM/HRM/ERP acronyms and marks within 1 month as warm', () => {
  const parsed = parseMetaFormFields([
    { name: 'which_service_are_you_interested_in?', values: ['crm_/_hrm_&_school_erp_software'] },
    { name: 'what_is_your_estimated_budget?', values: ['not_decided_yet'] },
    { name: 'when_do_you_want_to_start?', values: ['within_1_month'] },
    { name: 'city', values: ['Patna'] },
  ]);

  assert.equal(parsed.service, 'CRM / HRM & School ERP Software');
  assert.equal(parsed.value, 0);
  assert.equal(parsed.leadTemperature, 'warm');
  assert.equal(parsed.formAnswers.some((a) => a.label === 'City' && a.value === 'Patna'), true);
});

test('extractMetaFieldsFromNotes retroactively parses Meta Instant Form Responses notes', () => {
  const parsed = extractMetaFieldsFromNotes([
    {
      content: [
        'Meta Instant Form Responses:',
        '• Which service are you interested in?: mobile app development',
        '• What is your estimated budget?: ₹25,000 - ₹50,000',
        '• When do you want to start?: immediately',
        '• Tell us about your project: ecommerce app',
      ].join('\n'),
    },
  ]);

  assert.equal(parsed.service, 'Mobile App Development');
  assert.equal(parsed.budgetRange, '₹25,000 – ₹50,000');
  assert.equal(parsed.value, 50000);
  assert.equal(parsed.timeline, 'Immediately');
  assert.equal(parsed.leadTemperature, 'hot');
  assert.equal(parsed.projectDetails, 'ecommerce app');
  assert.equal(parsed.formAnswers.length, 4);
});

test('ingestMetaLeadObject enriches missing Meta fields on existing lead without reassigning or crossing tenants', async () => {
  const origFindOne = Lead.findOne;
  const origUpdateOne = Lead.updateOne;
  const updates = [];

  Lead.findOne = () => ({
    select: async () => ({
      _id: 'lead_1',
      tenantCompany: 'comp_A',
      service: '',
      budgetRange: '',
      timeline: '',
      projectDetails: '',
      description: '',
      formAnswers: [],
      value: 0,
      leadTemperature: 'warm',
      notes: [],
    }),
  });
  Lead.updateOne = async (filter, update) => {
    updates.push({ filter, update });
    return { modifiedCount: 1 };
  };

  try {
    // Cross-tenant must NOT enrich
    const cross = await metaCtrl.ingestMetaLeadObject({
      metaLead: {
        id: '123456789',
        field_data: [{ name: 'which_service_are_you_interested_in?', values: ['website_development'] }],
      },
      tenantCompany: 'comp_B',
    });
    assert.equal(cross.status, 'duplicate_meta_id');
    assert.equal(updates.length, 0);

    // Same tenant enriches missing fields only (never assignedTo)
    const same = await metaCtrl.ingestMetaLeadObject({
      metaLead: {
        id: '123456789',
        field_data: [
          { name: 'which_service_are_you_interested_in?', values: ['website_development'] },
          { name: 'what_is_your_estimated_budget?', values: ['₹50,000_-_₹1,00,000'] },
          { name: 'when_do_you_want_to_start?', values: ['immediately'] },
          { name: 'tell_us_about_your_project', values: ['Company website'] },
        ],
      },
      tenantCompany: 'comp_A',
    });
    assert.equal(same.status, 'enriched');
    assert.equal(updates.length, 1);
    const setDoc = updates[0].update.$set;
    assert.equal(setDoc.service, 'Website Development');
    assert.equal(setDoc.budgetRange, '₹50,000 – ₹1,00,000');
    assert.equal(setDoc.value, 100000);
    assert.equal(setDoc.timeline, 'Immediately');
    assert.equal(setDoc.leadTemperature, 'hot');
    assert.equal(setDoc.projectDetails, 'Company website');
    assert.equal('assignedTo' in setDoc, false);
    assert.equal(Array.isArray(setDoc.notes) && setDoc.notes.length === 1, true);
  } finally {
    Lead.findOne = origFindOne;
    Lead.updateOne = origUpdateOne;
  }
});

test('ingestMetaLeadObject passes assignedTo: null and skipRoundRobin: true for manual Super Admin assignment', async () => {
  const origFindOne = Lead.findOne;
  const origIntake = leadIntake.intakeLeadWithRouting;
  const origQueue = [];
  let captured = null;

  Lead.findOne = () => ({ select: async () => null });
  leadIntake.intakeLeadWithRouting = async (args) => {
    captured = args;
    return { isDuplicate: true, lead: { _id: 'dup_1' }, roundRobinAssigned: false };
  };

  try {
    const out = await metaCtrl.ingestMetaLeadObject({
      metaLead: {
        id: '987654321',
        field_data: [
          { name: 'full_name', values: ['Test User'] },
          { name: 'which_service_are_you_interested_in?', values: ['mobile_app_development'] },
        ],
      },
      tenantCompany: '507f1f77bcf86cd799439011',
    });
    assert.equal(out.status, 'duplicate_merged');
    assert.equal(captured.leadFields.assignedTo, null);
    assert.equal(captured.skipRoundRobin, true);
    assert.equal(captured.leadFields.service, 'Mobile App Development');
    assert.equal(origQueue.length, 0);
  } finally {
    Lead.findOne = origFindOne;
    leadIntake.intakeLeadWithRouting = origIntake;
  }
});

test('workflowController keeps round_robin_assign disabled by default and leadIntake guards territory auto-assign', () => {
  const wfSrc = fs.readFileSync(path.resolve(__dirname, '../controllers/workflowController.js'), 'utf8');
  const rrMatch = wfSrc.match(/actionType:\s*'round_robin_assign'[\s\S]{0,180}isActive:\s*(true|false)/);
  assert.ok(rrMatch, 'round_robin_assign default workflow entry should exist');
  assert.equal(rrMatch[1], 'false');

  const intakeSrc = fs.readFileSync(path.resolve(__dirname, '../utils/leadIntake.js'), 'utf8');
  assert.match(intakeSrc, /if\s*\(!leadFields\.assignedTo\s*&&\s*!skipRoundRobin\s*&&\s*effectiveCompanyId\)\s*\{[\s\S]{0,200}resolveTerritoryRule/);
});
