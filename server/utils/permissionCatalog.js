const MODULES = [
  'sales',
  'hrm',
  'finance',
  'marketing',
  'inventory',
  'support',
  'reports_analytics',
  'employee',
];

const ACTIONS = ['view', 'create', 'edit', 'delete', 'export'];

const SUB_FUNCTIONS = [
  // Sales CRM granular functions
  { key: 'leads_import', module: 'sales', label: 'Leads Excel / Text Import' },
  { key: 'leads_export', module: 'sales', label: 'Leads CSV Export' },
  { key: 'leads_delete', module: 'sales', label: 'Delete Leads (Single / Bulk)' },
  { key: 'leads_assign', module: 'sales', label: 'Re-assign / Bulk Assign Leads' },
  { key: 'meta_sync', module: 'sales', label: 'Meta Ads Sync & Diagnostics' },
  { key: 'ai_calling', module: 'sales', label: 'AI Calling & Routing Config' },
  { key: 'power_dialer', module: 'sales', label: 'Power Dialer Call Queue' },
  { key: 'quotations_manage', module: 'sales', label: 'Quotations & Revisions' },
  { key: 'proposals_manage', module: 'sales', label: 'Proposals Management' },
  { key: 'daily_activity', module: 'sales', label: 'Daily Activity Tracker' },
  { key: 'sales_planner', module: 'sales', label: 'Sales Planner' },
  { key: 'lead_tracking', module: 'sales', label: 'Lead Tracking Funnel' },

  // HRM granular functions
  { key: 'employees_manage', module: 'hrm', label: 'Add / Edit Employees' },
  { key: 'attendance_export', module: 'hrm', label: 'Export Attendance Reports' },
  { key: 'payroll_manage', module: 'hrm', label: 'Payroll Processing' },
  { key: 'leave_approve', module: 'hrm', label: 'Approve / Reject Leaves' },

  // Finance granular functions
  { key: 'invoices_create', module: 'finance', label: 'Create / Edit Invoices' },
  { key: 'invoices_delete', module: 'finance', label: 'Delete Invoices' },
  { key: 'payments_record', module: 'finance', label: 'Record Payments' },
  { key: 'gst_export', module: 'finance', label: 'GST & Tally XML Export' },

  // Marketing granular functions
  { key: 'whatsapp_broadcast', module: 'marketing', label: 'WhatsApp Broadcast Campaigns' },
  { key: 'campaigns_manage', module: 'marketing', label: 'Email & Ad Campaigns' },

  // Inventory & Support
  { key: 'inventory_adjust', module: 'inventory', label: 'Stock Adjustments & POs' },
  { key: 'tickets_delete', module: 'support', label: 'Delete Support Tickets' },
];

const SUB_FUNCTION_KEYS = new Set(SUB_FUNCTIONS.map((f) => f.key));

/**
 * Pure backward-compatible permission resolver.
 * Precedence:
 *  1. super_admin -> always true
 *  2. user.permissionOverrides.functions[fnKey] (if boolean)
 *  3. user.permissionOverrides.permissions[module][action] (if boolean)
 *  4. role.permissions._functions[fnKey] (if boolean)
 *  5. role.permissions[module][action] (if boolean)
 *  6. Default: true (preserves legacy behavior until explicitly denied)
 */
function resolveEffectivePermission({ user, roleDoc = null, module: mod, action, fnKey = null }) {
  const roleSlug = typeof user?.role === 'object' ? user.role?.slug : user?.role;
  if (String(roleSlug || '').toLowerCase() === 'super_admin') return true;

  const userOverrides = user?.permissionOverrides || {};
  const rolePerms = roleDoc?.permissions || (typeof user?.role === 'object' ? user.role?.permissions : null) || {};

  if (fnKey) {
    const userFn = userOverrides?.functions?.[fnKey];
    if (typeof userFn === 'boolean') return userFn;
  }

  if (mod && action) {
    const userAct = userOverrides?.permissions?.[mod]?.[action];
    if (typeof userAct === 'boolean') return userAct;
  }

  if (fnKey) {
    const roleFn = rolePerms?._functions?.[fnKey];
    if (typeof roleFn === 'boolean') return roleFn;
  }

  if (mod && action) {
    const roleAct = rolePerms?.[mod]?.[action];
    if (typeof roleAct === 'boolean') return roleAct;
  }

  return true;
}

function sanitizePermissionOverrides(input = {}) {
  const clean = { permissions: {}, functions: {} };
  if (input.permissions && typeof input.permissions === 'object' && !Array.isArray(input.permissions)) {
    for (const mod of MODULES) {
      const src = input.permissions[mod];
      if (!src || typeof src !== 'object') continue;
      for (const act of ACTIONS) {
        if (typeof src[act] === 'boolean') {
          if (!clean.permissions[mod]) clean.permissions[mod] = {};
          clean.permissions[mod][act] = src[act];
        }
      }
    }
  }
  if (input.functions && typeof input.functions === 'object' && !Array.isArray(input.functions)) {
    for (const [k, v] of Object.entries(input.functions)) {
      if (SUB_FUNCTION_KEYS.has(k) && typeof v === 'boolean') {
        clean.functions[k] = v;
      }
    }
  }
  return clean;
}

module.exports = {
  MODULES,
  ACTIONS,
  SUB_FUNCTIONS,
  SUB_FUNCTION_KEYS,
  resolveEffectivePermission,
  sanitizePermissionOverrides,
};
