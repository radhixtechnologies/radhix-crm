const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const User = require('../models/User');
const service = require('../services/employeeService');
const uri = process.env.MONGODB_URI || '';
test('employee edits update the linked login and preserve unrelated fields', {
  skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri),
}, async t => {
  await mongoose.connect(uri);
  const actor = { _id: new mongoose.Types.ObjectId(), role: 'super_admin' };
  const tag = actor._id.toString();
  const email = tag + '@example.org';
  const user = await User.create({ name: 'Initial', email, password: tag });
  const second = await User.create({ name: 'Other', email: 'other' + email, password: tag });
  t.after(async () => {
    await Employee.deleteMany({ user: { $in: [user._id, second._id] } });
    await User.deleteMany({ _id: { $in: [user._id, second._id] } });
    await mongoose.disconnect();
  });
  await Promise.all([Employee.init(), User.init()]);
  const fields = { designation: 'Associate', department: 'Sales', salary: 100, address: { street: 'North' } };
  const emp = await Employee.create({ ...fields, employeeId: tag, user: user._id });
  await Employee.create({ ...fields, employeeId: 'other' + tag, user: second._id });
  // Exercise the client's PUT and verification GET against the real controllers.
  const express = require('express');
  const controller = require('../controllers/employeeController');
  const { saveEmployee } = await import('../../client/src/services/saveEmployee.mjs');
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = actor; next(); });
  app.put('/employees/:id', controller.updateEmployee);
  app.get('/employees/:id', controller.getEmployee);
  const listener = app.listen(0, '127.0.0.1');
  await require('node:events').once(listener, 'listening');
  t.after(() => listener.close());
  const endpoint = 'http://127.0.0.1:' + listener.address().port;
  const send = async (path, data) => {
    const response = await fetch(endpoint + path, data ? {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    } : {});
    assert.equal(response.status, 200);
    return { data: await response.json() };
  };
  const verified = await saveEmployee({ put: send, get: path => send(path) }, emp.id, { name: 'New name only' });
  assert.equal(verified.data.data.user.name, 'New name only');
  assert.equal((await User.findById(user._id)).name, 'New name only');
  const directory = filters => service.getEmployees(filters, filters, actor);
  assert.equal((await directory({ search: 'New name only' })).data[0].id, emp.id);
  assert.equal((await directory({ search: 'New name only' })).meta.total, 1);
  assert.equal((await directory({ name: 'New name', email })).meta.total, 1);
  assert.equal((await directory({ search: '[' })).meta.total, 0);
  const sort = { email: tag, sortBy: 'user.name', sortOrder: 'desc', limit: 1 };
  assert.equal((await directory(sort)).data[0].user.name, 'Other');
  assert.equal((await directory({ ...sort, page: 2 })).data[0].user.name, 'New name only');
  assert.equal((await directory({ ...sort, sortOrder: 'asc' })).data[0].user.name, 'New name only');
  const edit = data => service.updateEmployee(emp.id, data, actor);
  const result = await edit({ name: ' Renamed ', email: 'NEW' + email, salary: 0, phone: '9123456789',
    address: { city: 'Delhi' }, emergencyContact: { name: 'Relative' }, workLocation: 'hybrid', managerCode: 'other' + tag, attendanceSettings: { shift: 'morning', gracePeriod: 0 },
    joiningDate: '2025-01-01', gender: 'female', department: 'IT', designation: 'Developer' });
  assert.equal(result.data.user.name, 'Renamed');
  assert.equal(result.data.user.email, 'new' + email);
  assert.equal((await User.findById(user._id)).department, 'IT');
  const row = await Employee.findById(emp.id);
  assert.equal(row.salary, 0);
  assert.equal(row.salaryHistory.length, 1);
  assert.equal(row.address.street, 'North');
  assert.equal(row.address.city, 'Delhi');
  assert.equal(row.emergencyContact.name, 'Relative');
  assert.equal(row.workLocation, 'hybrid');
  assert.equal(row.attendanceSettings.gracePeriod, 0);
  assert.equal(row.attendanceSettings.shift, 'morning');
  assert.ok(row.manager);
  await assert.rejects(edit({ manager: emp.id }), /reporting cycle/);
  await assert.rejects(edit({ managerCode: tag }), /reporting cycle/);
  await assert.rejects(edit({ name: ' ', salary: 1000 }), /required/);
  await assert.rejects(edit({ name: 'Bad', email: second.email, salary: 1000 }), /Email already/);
  await assert.rejects(edit({ name: 'Bad', employeeId: 'other' + tag }), /Employee ID already/);
  await assert.rejects(edit({ name: 'Bad', gender: 'invalid' }));
  assert.equal((await User.findById(user._id)).name, 'Renamed');
  assert.equal((await Employee.findById(emp.id)).salaryHistory.length, 1);
  await assert.rejects(service.updateEmployee(emp.id, { email: email }, user), /administrator access/);
  await service.updateEmployee(emp.id, { user: second._id, salary: 999, alternatePhone: '1234' }, user);
  const saved = await Employee.findById(emp.id);
  assert.equal(saved.user.toString(), user.id);
  assert.equal(saved.salary, 0);
  assert.equal(saved.alternatePhone, '1234');
});
