const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveEffectivePermission,
  sanitizePermissionOverrides,
} = require('../utils/permissionCatalog');
const { checkActionPermission } = require('../middlewares/auth');
const User = require('../models/User');

test('resolveEffectivePermission enforces exact precedence: super_admin > user fn > user action > role fn > role action > default true', () => {
  assert.equal(
    resolveEffectivePermission({
      user: { role: 'super_admin', permissionOverrides: { functions: { leads_delete: false } } },
      roleDoc: { permissions: { sales: { delete: false } } },
      module: 'sales',
      action: 'delete',
      fnKey: 'leads_delete',
    }),
    true
  );

  // User function override beats role action and role function
  assert.equal(
    resolveEffectivePermission({
      user: { role: 'sales_employee', permissionOverrides: { functions: { leads_export: true } } },
      roleDoc: { permissions: { sales: { export: false }, _functions: { leads_export: false } } },
      module: 'sales',
      action: 'export',
      fnKey: 'leads_export',
    }),
    true
  );

  // User action deny beats role action allow
  assert.equal(
    resolveEffectivePermission({
      user: { role: 'sales_employee', permissionOverrides: { permissions: { sales: { delete: false } } } },
      roleDoc: { permissions: { sales: { delete: true } } },
      module: 'sales',
      action: 'delete',
      fnKey: 'leads_delete',
    }),
    false
  );

  // Role sub-function deny blocks when user has no override
  assert.equal(
    resolveEffectivePermission({
      user: { role: 'sales_employee', permissionOverrides: {} },
      roleDoc: { permissions: { _functions: { meta_sync: false } } },
      module: 'sales',
      action: 'view',
      fnKey: 'meta_sync',
    }),
    false
  );

  // Unconfigured legacy roles default to allow
  assert.equal(
    resolveEffectivePermission({
      user: { role: 'sales_employee' },
      roleDoc: { permissions: {} },
      module: 'sales',
      action: 'view',
      fnKey: 'power_dialer',
    }),
    true
  );
});

test('sanitizePermissionOverrides strips unknown modules, actions, and function keys', () => {
  const clean = sanitizePermissionOverrides({
    permissions: {
      sales: { view: true, delete: false, hack: true },
      bogus: { view: false },
    },
    functions: {
      leads_export: false,
      unknown_fn: false,
      power_dialer: 'not-bool',
    },
  });
  assert.deepEqual(clean, {
    permissions: { sales: { view: true, delete: false } },
    functions: { leads_export: false },
  });
});

test('checkActionPermission blocks denied requests with 403 and allows permitted requests', async () => {
  const mw = checkActionPermission('sales', 'delete', 'leads_delete');
  let nextCalled = false;
  const blockedRes = {
    statusCode: 200,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
  await mw(
    {
      user: {
        role: { slug: 'sales_employee', permissions: { sales: { delete: false } } },
        permissionOverrides: {},
      },
    },
    blockedRes,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(blockedRes.statusCode, 403);

  let allowedCalled = false;
  await mw(
    {
      user: {
        role: { slug: 'sales_employee', permissions: { sales: { delete: false } } },
        permissionOverrides: { functions: { leads_delete: true } },
      },
    },
    blockedRes,
    () => { allowedCalled = true; }
  );
  assert.equal(allowedCalled, true);
});

test('User schema stores permissionOverrides cleanly', () => {
  assert.ok(User.schema.path('permissionOverrides.permissions'));
  assert.ok(User.schema.path('permissionOverrides.functions'));
});
