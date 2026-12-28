/**
 * One-time safe backfill script for Asset.company on existing MongoDB documents.
 *
 * Usage (dry-run by default):
 *   node server/scripts/backfillAssetCompany.js
 *
 * Apply changes:
 *   node server/scripts/backfillAssetCompany.js --apply
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const Asset = require('../models/Asset');
const Employee = require('../models/Employee');
const User = require('../models/User');

const shouldApply = process.argv.includes('--apply');

async function resolveCompanyForAsset(asset) {
  if (asset.assignedTo) {
    const emp = await Employee.findById(asset.assignedTo).select('company user').lean();
    if (emp?.company) return { companyId: emp.company, source: 'assignedTo.company' };
    if (emp?.user) {
      const usr = await User.findById(emp.user).select('company').lean();
      if (usr?.company) return { companyId: usr.company, source: 'assignedTo.user.company' };
    }
  }
  if (asset.createdBy) {
    const creator = await User.findById(asset.createdBy).select('company').lean();
    if (creator?.company) return { companyId: creator.company, source: 'createdBy.company' };
  }
  return null;
}

async function run() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) {
    console.error('MONGODB_URI is not set in environment.');
    process.exit(1);
  }

  await mongoose.connect(uri);
  console.log(`Connected. Mode: ${shouldApply ? 'APPLY' : 'DRY-RUN'}`);

  const orphans = await Asset.find({
    $or: [{ company: null }, { company: { $exists: false } }],
  }).select('_id name assetCode assignedTo createdBy company').lean();

  console.log(`Found ${orphans.length} asset(s) missing company.`);
  let resolved = 0;
  let unresolved = 0;

  for (const asset of orphans) {
    const match = await resolveCompanyForAsset(asset);
    if (!match) {
      unresolved += 1;
      console.log(`  [SKIP] ${asset.assetCode || asset._id} (${asset.name || 'unnamed'}) -> no company owner found`);
      continue;
    }
    resolved += 1;
    console.log(`  [${shouldApply ? 'UPDATE' : 'PLAN'}] ${asset.assetCode || asset._id} -> ${match.companyId} (${match.source})`);
    if (shouldApply) {
      await Asset.updateOne({ _id: asset._id }, { $set: { company: match.companyId } });
    }
  }

  console.log(`Summary: total=${orphans.length}, resolved=${resolved}, unresolved=${unresolved}, applied=${shouldApply}`);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
