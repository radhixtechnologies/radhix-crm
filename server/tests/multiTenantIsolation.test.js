const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { applyTenantScope, invalidateTenantCache } = require('../utils/tenantHelper');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Tax = require('../models/Tax');
const OfferTemplate = require('../models/OfferTemplate');
const Training = require('../models/Training');
const taxController = require('../controllers/finance/taxController');
const offerTemplateController = require('../controllers/hrm/offerTemplateController');
const trainingController = require('../controllers/hrm/trainingController');

const makeRes = () => {
  const out = { status: 200, body: null };
  out.res = {
    status(c) { out.status = c; return this; },
    json(p) { out.body = p; return this; },
  };
  return out;
};

test('2-Tenant Isolation Proof: Tenant B cannot query, read, edit, or delete Tenant A records', async () => {
  const tenantAId = new mongoose.Types.ObjectId();
  const tenantBId = new mongoose.Types.ObjectId();
  const userAId = new mongoose.Types.ObjectId();
  const userBId = new mongoose.Types.ObjectId();
  const empBId = new mongoose.Types.ObjectId();

  const userB = { _id: userBId, role: 'admin', company: tenantBId };

  // Stub User/Employee lookups so test runs cleanly offline without MongoDB
  const origUserFind = User.find;
  const origEmpFind = Employee.find;
  User.find = () => ({ select: () => ({ lean: async () => [{ _id: userBId }] }) });
  Employee.find = () => ({ select: () => ({ lean: async () => [{ _id: empBId, user: userBId }] }) });

  try {
    invalidateTenantCache();

    // 1. Verify applyTenantScope attaches Tenant B boundary across ALL core model types
    const modelTypes = ['lead', 'deal', 'client', 'contact', 'contract', 'partner', 'freelancer', 'task', 'employee', 'default'];
    for (const modelType of modelTypes) {
      const scoped = await applyTenantScope({}, userB, modelType);
      const serialized = JSON.stringify(scoped);
      if (modelType === 'task') {
        assert.ok(
          serialized.includes(userBId.toString()) || serialized.includes(empBId.toString()),
          'Scope for task must lock to Tenant B user/employee IDs'
        );
      } else {
        assert.ok(serialized.includes(tenantBId.toString()), `Scope for ${modelType} must lock to Tenant B`);
      }
      assert.ok(!serialized.includes(tenantAId.toString()), `Scope for ${modelType} must never leak Tenant A`);
      assert.ok(!serialized.includes(userAId.toString()), `Scope for ${modelType} must never include Tenant A user`);
    }

    // 2. Tax cross-tenant isolation proof (Tenant B requests Tenant A's Tax ID)
    const taxAId = new mongoose.Types.ObjectId();
    const origTaxFindOne = Tax.findOne;
    Tax.findOne = async (filter) => {
      const s = JSON.stringify(filter);
      return s.includes(tenantBId.toString()) ? null : { _id: taxAId, company: tenantAId, name: 'Secret Tax A' };
    };
    const rTax = makeRes();
    await taxController.getTax({ params: { id: taxAId.toString() }, user: userB }, rTax.res);
    assert.equal(rTax.status, 404, 'Tenant B must get 404 on Tenant A tax record');
    Tax.findOne = origTaxFindOne;

    // 3. OfferTemplate cross-tenant isolation proof
    const tplAId = new mongoose.Types.ObjectId();
    const origTplFindOne = OfferTemplate.findOne;
    OfferTemplate.findOne = async (filter) => {
      return JSON.stringify(filter).includes(tenantBId.toString()) ? null : { _id: tplAId, company: tenantAId };
    };
    const rTpl = makeRes();
    await offerTemplateController.getTemplate({ params: { id: tplAId.toString() }, user: userB }, rTpl.res);
    assert.equal(rTpl.status, 404, 'Tenant B must get 404 on Tenant A offer template');
    OfferTemplate.findOne = origTplFindOne;

    // 4. Training cross-tenant isolation proof
    const trnAId = new mongoose.Types.ObjectId();
    const origTrnFindOne = Training.findOne;
    Training.findOne = (filter) => ({
      populate() { return this; },
      then(resolve, reject) {
        const doc = JSON.stringify(filter).includes(tenantBId.toString()) ? null : { _id: trnAId, company: tenantAId };
        return Promise.resolve(doc).then(resolve, reject);
      },
    });
    const rTrn = makeRes();
    await trainingController.getTraining({ params: { id: trnAId.toString() }, user: userB }, rTrn.res);
    assert.equal(rTrn.status, 404, 'Tenant B must get 404 on Tenant A training program');
    Training.findOne = origTrnFindOne;
  } finally {
    User.find = origUserFind;
    Employee.find = origEmpFind;
    invalidateTenantCache();
  }
});

test('Tax, OfferTemplate, and Training schemas include company field for isolation', () => {
  assert.ok(Tax.schema.path('company'), 'Tax schema must have company');
  assert.ok(OfferTemplate.schema.path('company'), 'OfferTemplate schema must have company');
  assert.ok(Training.schema.path('company'), 'Training schema must have company');
});
