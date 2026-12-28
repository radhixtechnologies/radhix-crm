/**
 * Helper script to update a company's enabled industry suites cleanly.
 * Usage:
 *   node server/scripts/setCompanySuites.js <companyId>            # clears all suites (sets general)
 *   node server/scripts/setCompanySuites.js <companyId> real-estate,institute
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const Company = require('../models/Company');
const { INDUSTRY_SUITE_IDS } = require('../utils/subscriptionEntitlements');

async function run() {
  const companyId = process.argv[2];
  const suitesArg = process.argv[3] || '';
  if (!companyId || !mongoose.isValidObjectId(companyId)) {
    console.error('Usage: node server/scripts/setCompanySuites.js <validCompanyId> [suite1,suite2]');
    process.exit(1);
  }

  const nextSuites = suitesArg
    ? [...new Set(suitesArg.split(',').map((s) => s.trim().toLowerCase()).filter((s) => INDUSTRY_SUITE_IDS.includes(s)))]
    : [];

  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });

  const nextIndustry = nextSuites.length > 0 ? nextSuites[0] : 'general';
  const res = await Company.updateOne(
    { _id: companyId },
    { $set: { 'subscription.allowedSuites': nextSuites, industry: nextIndustry } }
  );
  const after = await Company.findById(companyId)
    .select('name industry subscription.allowedSuites subscription.planSlug')
    .lean();

  console.log(JSON.stringify({ modified: res.modifiedCount, after }, null, 2));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
