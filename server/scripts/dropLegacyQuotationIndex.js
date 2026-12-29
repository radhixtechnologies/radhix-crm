/**
 * Drops legacy single-field global unique index `quotationNumber_1` if present,
 * ensuring the tenant-scoped compound index `{ tenantCompany: 1, quotationNumber: 1 }`
 * is active across multi-tenant production databases.
 *
 * Usage:
 *   node server/scripts/dropLegacyQuotationIndex.js          # dry-run
 *   node server/scripts/dropLegacyQuotationIndex.js --apply  # drop legacy index & sync
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const Quotation = require('../models/Quotation');

const shouldApply = process.argv.includes('--apply');

async function run() {
  await mongoose.connect(process.env.MONGODB_URI || process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  const indexes = await Quotation.collection.indexes();
  const legacy = indexes.find((idx) => idx.name === 'quotationNumber_1' && idx.unique);

  const result = {
    mode: shouldApply ? 'APPLY' : 'DRY-RUN',
    hasLegacyGlobalIndex: Boolean(legacy),
    currentIndexes: indexes.map((i) => ({ name: i.name, key: i.key, unique: Boolean(i.unique) })),
    dropped: false,
  };

  if (legacy && shouldApply) {
    await Quotation.collection.dropIndex('quotationNumber_1');
    await Quotation.syncIndexes();
    result.dropped = true;
  }

  console.log(JSON.stringify(result, null, 2));
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('Index check failed:', err.message);
  process.exit(1);
});
