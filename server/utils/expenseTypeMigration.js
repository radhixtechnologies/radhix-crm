const Expense = require('../models/Expense');

const OFFICE_CATEGORIES = [
  'office-rent',
  'electricity-utilities',
  'salary-wages',
  'pantry-tea',
  'stationery-supplies',
  'maintenance-repairs',
  'internet',
  'hardware',
  'office',
];

const OPERATIONAL_CATEGORIES = [
  'hosting',
  'domain',
  'travel',
  'tools',
  'training',
  'taxes-compliance',
  'server',
  'marketing',
  'other',
];

const migrateExpenseTypes = async () => {
  const results = await Promise.all([
    Expense.updateMany(
      { category: { $in: OFFICE_CATEGORIES }, relatedDeal: null, expenseType: { $ne: 'office' } },
      { $set: { expenseType: 'office' } }
    ),
    Expense.updateMany(
      {
        expenseType: { $ne: 'deal' },
        $or: [{ relatedDeal: { $exists: true, $ne: null } }, { category: 'vendor-payout' }],
      },
      { $set: { expenseType: 'deal' } }
    ),
    Expense.updateMany(
      { category: { $in: OPERATIONAL_CATEGORIES }, relatedDeal: null, expenseType: { $ne: 'operational' } },
      { $set: { expenseType: 'operational' } }
    ),
  ]);
  const changedCount = results.reduce((sum, result) => sum + (result.modifiedCount || result.nModified || 0), 0);
  if (changedCount > 0) {
    console.log(`[Expense Migration] Updated legacy expense scopes: ${changedCount}`);
  }
  return changedCount;
};

module.exports = migrateExpenseTypes;
