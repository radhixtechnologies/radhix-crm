const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const service = require('../services/leaveService');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Leave = require('../models/Leave');
const uri = process.env.MONGODB_URI || '';
test('leave filters run before pagination and include overlapping dates', {
  skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri),
}, async t => {
  await mongoose.connect(uri);
  const id = () => new mongoose.Types.ObjectId();
  const user = { _id: id(), role: 'super_admin' };
  const a = id(), b = id(), person = id();
  t.after(async () => {
    await Leave.deleteMany({ employee: { $in: [a, b] } });
    await Employee.deleteMany({ _id: { $in: [a, b] } });
    await User.deleteOne({ _id: person });
    await mongoose.disconnect();
  });
  await User.collection.insertOne({ _id: person, name: 'Test [Morgan]' });
  await Employee.collection.insertMany([{ _id: a, department: 'QA', user: person, employeeId: 'QA123' },
    { _id: b, department: 'HR', employeeId: 'HR123' }]);
  await Leave.collection.insertMany([a, b, a, a].map((employee, i) => ({
    employee, type: 'annual', reason: 'Travel', startDate: new Date('2026-12-01'),
    endDate: new Date(i === 3 ? '2026-12-02' : '2026-12-12')
  })));
  const filters = { startDate: '2026-12-10', endDate: '2026-12-11', department: 'QA', limit: 1 };
  const list = options => service.getLeaves(options, {}, user);
  const first = await list(filters);
  assert.equal(first.meta.total, 2);
  assert.equal(first.meta.pages, 2);
  const second = await list({ ...filters, page: 2 });
  assert.notEqual(first.data[0].id, second.data[0].id);
  assert.equal(second.data[0].employee.department, 'QA');
  assert.equal((await list({ search: '[Morgan]' })).meta.total, 3);
  assert.equal((await list({ search: 'QA123', department: 'HR' })).meta.total, 0);
  await assert.rejects(list({ ...filters, endDate: '2026-11-01' }), /Invalid leave date range/);
});
