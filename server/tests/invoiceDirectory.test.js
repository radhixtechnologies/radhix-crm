const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Client = require('../models/Client');
const Invoice = require('../models/Invoice');
const { getInvoices } = require('../controllers/financeController');
const uri = process.env.MONGODB_URI || '';
test('invoice search, date boundaries and totals work across pages', {
  skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri),
}, async t => {
  await mongoose.connect(uri);
  const client = new mongoose.Types.ObjectId();
  const name = 'QA [' + client + ']';
  t.after(async () => {
    await Invoice.deleteMany({ client });
    await Client.deleteOne({ _id: client });
    await mongoose.disconnect();
  });
  await Client.collection.insertOne({ _id: client, name });
  await Invoice.collection.insertMany([1,2,3].map(i => ({
    client, invoiceNumber: String(client) + '-' + i, total: 100, amountPaid: 40, balanceDue: 60,
    issueDate: new Date('2026-12-0' + i + 'T16:00:00Z'), createdAt: new Date('2026-12-01'),
  })));
  async function list(filters) {
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    await getInvoices({ query: { search: name, ...filters }, user: { role: 'super_admin' } }, res);
    return res;
  }
  const first = (await list({ page: 1, limit: 2 })).body;
  const second = (await list({ page: 2, limit: 2 })).body;
  assert.equal(first.total, 3);
  assert.equal(first.summary.totalAmount, 300);
  assert.equal(second.summary.pendingAmount, 180);
  assert.equal(second.data.length, 1);
  assert.equal(new Set([...first.data,...second.data].map(r => r.id)).size, 3);
  assert.equal((await list({ endDate: '2026-12-02' })).body.count, 2);
  assert.equal((await list({ startDate: '2026-12-03' })).body.count, 1);
  assert.equal((await list({ page: 0 })).code, 400);
});
