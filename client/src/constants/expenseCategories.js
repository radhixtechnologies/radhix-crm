export const EXPENSE_CATEGORY_ITEMS = [
  // Office Overhead Costs
  { value: 'office-rent', label: 'Office Rent & Lease', expenseType: 'office', presetTitle: 'Monthly Office Rent', vendorHint: 'Landlord / Property Owner', defaultRecurring: true },
  { value: 'electricity-utilities', label: 'Electricity, Water & Utilities', expenseType: 'office', presetTitle: 'Office Electricity & Utility Bill', vendorHint: 'DISCOM / Electricity Board', defaultRecurring: true },
  { value: 'salary-wages', label: 'Staff Salaries, Stipends & Wages', expenseType: 'office', presetTitle: 'Staff Salary / Stipend Payout', vendorHint: 'Team Member / Payroll', defaultRecurring: true },
  { value: 'pantry-tea', label: 'Pantry, Tea, Coffee & Snacks', expenseType: 'office', presetTitle: 'Office Pantry / Tea & Snacks', vendorHint: 'Tea / Grocery Vendor', defaultRecurring: false },
  { value: 'stationery-supplies', label: 'Office Supplies & Stationery', expenseType: 'office', presetTitle: 'Stationery, Printing & Supplies', vendorHint: 'Stationery Vendor', defaultRecurring: false },
  { value: 'maintenance-repairs', label: 'Repairs, AC & Housekeeping', expenseType: 'office', presetTitle: 'Office Maintenance / Cleaning', vendorHint: 'Facility / Technician', defaultRecurring: true },
  { value: 'internet', label: 'Internet, WiFi & Phone Bills', expenseType: 'office', presetTitle: 'Office WiFi & Telecom Bill', vendorHint: 'Airtel / Jio / ISP', defaultRecurring: true },
  { value: 'office', label: 'General Office Expense', expenseType: 'office', presetTitle: 'Office Expense', vendorHint: 'Office Vendor', defaultRecurring: false },

  // Business Operations, Marketing & Deal Costs
  { value: 'vendor-payout', label: 'Vendor / Partner / Freelancer Payout', expenseType: 'deal', presetTitle: 'Vendor / Partner Payout', vendorHint: 'External Vendor / Partner', defaultRecurring: false },
  { value: 'marketing', label: 'Marketing, Ads & Lead Gen', expenseType: 'operational', presetTitle: 'Ad Spend / Justdial / Meta Ads', vendorHint: 'Meta / Google / Justdial', defaultRecurring: false },
  { value: 'travel', label: 'Travel, Fuel & Conveyance', expenseType: 'operational', presetTitle: 'Client Visit / Fuel / Travel', vendorHint: 'Fuel / Cab / Travel', defaultRecurring: false },
  { value: 'tools', label: 'Software & SaaS Subscriptions', expenseType: 'operational', presetTitle: 'Software Subscription', vendorHint: 'SaaS / Tool Provider', defaultRecurring: true },
  { value: 'hosting', label: 'Web Hosting', expenseType: 'operational', presetTitle: 'Hosting Renewal', vendorHint: 'AWS / Hostinger', defaultRecurring: true },
  { value: 'server', label: 'Server & Cloud Charges', expenseType: 'operational', presetTitle: 'Cloud Server Charges', vendorHint: 'AWS / DigitalOcean', defaultRecurring: true },
  { value: 'domain', label: 'Domain Purchase / Renewal', expenseType: 'operational', presetTitle: 'Domain Renewal', vendorHint: 'GoDaddy / Cloudflare', defaultRecurring: true },
  { value: 'hardware', label: 'Laptops, Furniture & Hardware', expenseType: 'office', presetTitle: 'Hardware / Office Equipment', vendorHint: 'Electronics Store', defaultRecurring: false },
  { value: 'training', label: 'Training, Events & Team Outing', expenseType: 'operational', presetTitle: 'Team Training / Event', vendorHint: 'Trainer / Venue', defaultRecurring: false },
  { value: 'taxes-compliance', label: 'GST, CA Fees & Compliance', expenseType: 'operational', presetTitle: 'CA / GST / Legal Compliance Fee', vendorHint: 'Chartered Accountant / Govt', defaultRecurring: false },
  { value: 'other', label: 'Miscellaneous / Other', expenseType: 'operational', presetTitle: 'Misc Expense', vendorHint: 'Vendor', defaultRecurring: false },
];

const CATEGORY_MAP = new Map(EXPENSE_CATEGORY_ITEMS.map((item) => [item.value, item]));

export const QUICK_OFFICE_PRESETS = EXPENSE_CATEGORY_ITEMS.filter((item) =>
  ['office-rent', 'electricity-utilities', 'salary-wages', 'pantry-tea', 'internet', 'maintenance-repairs', 'stationery-supplies', 'marketing'].includes(item.value)
);

export const EXPENSE_SCOPE_LABELS = {
  office: 'Office Cost',
  deal: 'Deal Expense',
  operational: 'Business Ops',
};

export const getExpenseCategoryLabel = (category) => CATEGORY_MAP.get(category)?.label || category || 'Other';

export const inferExpenseType = (category, relatedDeal, explicitType) => {
  if (relatedDeal) return 'deal';
  if (['office', 'deal', 'operational'].includes(explicitType)) return explicitType;
  return CATEGORY_MAP.get(category)?.expenseType || 'office';
};
