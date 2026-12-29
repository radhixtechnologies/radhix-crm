/**
 * Disables automatic lead round-robin assignment across all WorkflowRules & Companies
 * so Super Admin assigns every incoming lead manually.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const WorkflowRule = require('../models/WorkflowRule');
const Company = require('../models/Company');

async function run() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });

  const wfRes = await WorkflowRule.updateMany(
    { actionType: 'round_robin_assign' },
    { $set: { isActive: false } }
  );
  const compRes = await Company.updateMany(
    {},
    { $set: { 'leadRouting.roundRobinEnabled': false } }
  );

  console.log(JSON.stringify({
    workflowRulesDisabled: wfRes.modifiedCount,
    companiesUpdated: compRes.modifiedCount,
  }, null, 2));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Failed:', err.message);
  process.exit(1);
});
