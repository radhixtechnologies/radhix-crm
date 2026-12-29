/**
 * Backfills structured Meta Instant Form columns (`service`, `budgetRange`,
 * `timeline`, `projectDetails`, `formAnswers`, `value`, `description`, `leadTemperature`)
 * onto existing Meta leads from their `notes` entries.
 *
 * Usage:
 *   node server/scripts/backfillMetaLeadFields.js          # dry-run
 *   node server/scripts/backfillMetaLeadFields.js --apply  # write changes
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const Lead = require('../models/Lead');
const { extractMetaFieldsFromNotes } = require('../utils/metaFormParser');

const shouldApply = process.argv.includes('--apply');

async function run() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });

  const leads = await Lead.find({
    source: 'meta',
    isDeleted: { $ne: true },
  }).select('_id name service budgetRange timeline projectDetails formAnswers value description leadTemperature notes').lean();

  let updated = 0;
  let skipped = 0;

  for (const lead of leads) {
    const parsed = extractMetaFieldsFromNotes(lead.notes || []);
    if (!parsed.service && !parsed.budgetRange && !parsed.timeline && !parsed.projectDetails && parsed.formAnswers.length === 0) {
      skipped += 1;
      continue;
    }

    const patch = {};
    if (parsed.service && !lead.service) patch.service = parsed.service;
    if (parsed.budgetRange && !lead.budgetRange) patch.budgetRange = parsed.budgetRange;
    if (parsed.timeline && !lead.timeline) patch.timeline = parsed.timeline;
    if (parsed.projectDetails && !lead.projectDetails) patch.projectDetails = parsed.projectDetails;
    if (parsed.projectDetails && !lead.description) patch.description = parsed.projectDetails;
    if (parsed.formAnswers.length && (!Array.isArray(lead.formAnswers) || lead.formAnswers.length === 0)) {
      patch.formAnswers = parsed.formAnswers;
    }
    if (parsed.value > 0 && (!lead.value || lead.value === 0)) patch.value = parsed.value;
    if (parsed.leadTemperature === 'hot' && lead.leadTemperature !== 'hot') {
      patch.leadTemperature = 'hot';
    }

    if (Object.keys(patch).length === 0) {
      skipped += 1;
      continue;
    }

    updated += 1;
    if (shouldApply) {
      await Lead.updateOne({ _id: lead._id }, { $set: patch });
    }
  }

  console.log(JSON.stringify({ mode: shouldApply ? 'APPLY' : 'DRY-RUN', totalMetaLeads: leads.length, updated, skipped }, null, 2));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Backfill failed:', err.message);
  process.exit(1);
});
