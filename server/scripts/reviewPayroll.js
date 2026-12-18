// Read-only reconciliation aid. Never infer a payment from an application status.
function review(row) {
  const flags = [];
  const { year, month, basicSalary, grossSalary, deductions, netSalary, paidAt, status } = row;
  if (!Number.isInteger(year) || year < 1000 || year > 9999 || !Number.isInteger(month) || month < 1 || month > 12) flags.push('invalidPeriod');
  const valid = [grossSalary, deductions, netSalary].every(n => Number.isFinite(n) && n >= 0);
  if (!valid || Math.abs(grossSalary - deductions - netSalary) >= 0.01) flags.push('amountMismatch');
  if (status === 'paid' && (!(paidAt instanceof Date) || !Number.isFinite(paidAt.getTime()))) flags.push('missingPaymentDate');
  if (status !== 'paid' && paidAt) flags.push('unexpectedPaymentDate');
  if (status === 'paid' && paidAt instanceof Date && valid && grossSalary > 0 &&
      basicSalary === Math.round(grossSalary / 2) && deductions === Math.round(basicSalary * 0.12)) {
    // Old generated slips used local midnight on day 28. Check UTC and India time.
    const matches = [0, 19800000].some(offset => {
      const date = new Date(paidAt.getTime() + offset);
      return date.getUTCFullYear() === year && date.getUTCMonth() + 1 === month && date.getUTCDate() === 28;
    });
    if (matches) flags.push('legacyPattern');
  }
  return flags;
}

async function summarize(cursor) {
  const result = { checked: 0, flagged: 0, counts: {} };
  for await (const row of cursor) {
    result.checked++;
    const flags = review(row);
    if (flags.length) result.flagged++;
    for (const flag of flags) result.counts[flag] = (result.counts[flag] || 0) + 1;
  }
  return result;
}

async function run() {
  const { MongoClient } = require('mongoose').mongo;
  const uri = process.env.PAYROLL_REVIEW_URI;
  const name = process.env.PAYROLL_REVIEW_DB;
  if (!uri || !name) throw new Error('Missing dedicated read-only database settings');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const db = client.db(name);
    if (!await db.listCollections({ name: 'payrolls' }, { nameOnly: true }).hasNext()) throw new Error('Missing payroll collection');
    const cursor = db.collection('payrolls').find({}, {
      projection: { _id: 0, status: 1, month: 1, year: 1, paidAt: 1, basicSalary: 1, grossSalary: 1, deductions: 1, netSalary: 1 },
      batchSize: 250,
    });
    console.log(JSON.stringify(await summarize(cursor)));
  } finally { await client.close(); }
}

if (require.main === module) run().catch(() => {
  console.error('Review failed. Check PAYROLL_REVIEW_URI, PAYROLL_REVIEW_DB and read access.');
  process.exitCode = 1;
});
module.exports = { review, summarize };
