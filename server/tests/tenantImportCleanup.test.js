const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { previewImport, importEmployees } = require('../controllers/employeeImportExportController');
const { previewLeads } = require('../controllers/sales/leadImportController');

const invokeHandler = (handler, req) => new Promise((resolve, reject) => {
  const res = {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      resolve({ statusCode: this.statusCode, body });
      return this;
    },
  };
  handler(req, res, reject);
});

test('employee and sales import handlers remove tenant upload files after processing', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'crm-import-cleanup-'));
  const csv = 'employeeId,firstName,lastName,email\nE-1,Ada,Lovelace,ada@example.com\n';
  const filePath = path.join(directory, 'employees.csv');

  try {
    await fs.writeFile(filePath, csv);
    const employeePreview = await invokeHandler(previewImport, { file: { path: filePath } });
    assert.equal(employeePreview.body.data.count, 1);
    await assert.rejects(fs.stat(filePath), { code: 'ENOENT' });

    await fs.writeFile(filePath, csv);
    const employeeImport = await invokeHandler(importEmployees, { file: { path: filePath } });
    assert.equal(employeeImport.body.data.count, 1);
    await assert.rejects(fs.stat(filePath), { code: 'ENOENT' });

    await fs.writeFile(filePath, 'name,email,phone\nAda Lovelace,ada@example.com,1234567890\n');
    const leadPreview = await invokeHandler(previewLeads, { file: { path: filePath } });
    assert.equal(leadPreview.body.data.totalRows, 1);
    await assert.rejects(fs.stat(filePath), { code: 'ENOENT' });
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
});
