const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const runAttendanceAutoClose = require('../jobs/attendanceAutoCloseJob');

test('computeIstEndOfDay sets checkout to 23:59:00 IST on the exact IST calendar day', () => {
  // 2026-12-28 04:00 UTC === 2026-12-28 09:30 IST -> 2026-12-28 23:59:00 IST === 2026-12-28 18:29:00 UTC
  const morningUtc = new Date('2026-12-28T04:00:00.000Z');
  const eod1 = runAttendanceAutoClose.computeIstEndOfDay(morningUtc);
  assert.equal(eod1.toISOString(), '2026-12-28T18:29:00.000Z');

  // 2026-12-28 20:00 UTC === 2026-12-29 01:30 IST -> 2026-12-29 23:59:00 IST === 2026-12-29 18:29:00 UTC
  const lateNightUtc = new Date('2026-12-28T20:00:00.000Z');
  const eod2 = runAttendanceAutoClose.computeIstEndOfDay(lateNightUtc);
  assert.equal(eod2.toISOString(), '2026-12-29T18:29:00.000Z');
});

test('server.js schedules nightly attendance auto-close at 23:59 IST', () => {
  const serverSrc = fs.readFileSync(path.resolve(__dirname, '../server.js'), 'utf8');
  assert.match(serverSrc, /cron\.schedule\('59 23 \* \* \*'.*attendanceAutoClose.*Asia\/Kolkata/);
});

test('Sales & CRM ownership controllers restrict cross-user visibility strictly to super_admin', () => {
  const strictFiles = [
    'controllers/sales/leadController.js',
    'controllers/sales/followupController.js',
    'controllers/sales/dealController.js',
    'controllers/dealController.js',
    'controllers/sales/clientController.js',
    'controllers/sales/quotationController.js',
    'controllers/sales/proposalController.js',
    'controllers/contactController.js',
    'controllers/sales/dailyActivityController.js',
    'controllers/sales/dashboardController.js',
    'controllers/whatsappInboxController.js',
    'controllers/sales/leadImportController.js',
    'controllers/searchController.js',
  ];

  for (const rel of strictFiles) {
    const src = fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');
    assert.equal(
      src.includes('isTeamManagerOrAdmin'),
      false,
      `${rel} should not grant cross-user sales access via isTeamManagerOrAdmin`
    );
  }
});
