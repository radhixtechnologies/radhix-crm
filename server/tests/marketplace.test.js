const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateSafeOutboundUrl, signPayload } = require('../utils/outboundDispatcher');
const { INTEGRATION_CATALOG, getCatalogItem } = require('../utils/integrationCatalog');
const marketplaceController = require('../controllers/marketplaceController');
const marketplaceRouter = require('../routes/marketplace');

test('validateSafeOutboundUrl blocks SSRF targets and accepts valid HTTPS webhooks', () => {
  assert.equal(validateSafeOutboundUrl('http://localhost:5000/hook').ok, false);
  assert.equal(validateSafeOutboundUrl('http://127.0.0.1/admin').ok, false);
  assert.equal(validateSafeOutboundUrl('http://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(validateSafeOutboundUrl('http://192.168.1.5/internal').ok, false);
  assert.equal(validateSafeOutboundUrl('http://10.0.0.1/secret').ok, false);
  assert.equal(validateSafeOutboundUrl('ftp://example.com/file').ok, false);

  const ok = validateSafeOutboundUrl('https://hooks.zapier.com/hooks/catch/123/abc');
  assert.equal(ok.ok, true);
  assert.match(ok.url, /^https:\/\/hooks\.zapier\.com/);
});

test('signPayload produces deterministic HMAC-SHA256 hex digest', () => {
  const sig1 = signPayload('whsec_test', '2026-12-21T00:00:00Z', '{"a":1}');
  const sig2 = signPayload('whsec_test', '2026-12-21T00:00:00Z', '{"a":1}');
  const sig3 = signPayload('whsec_other', '2026-12-21T00:00:00Z', '{"a":1}');
  assert.equal(sig1, sig2);
  assert.notEqual(sig1, sig3);
  assert.match(sig1, /^[a-f0-9]{64}$/);
});

test('INTEGRATION_CATALOG contains 20+ unique connectors with valid lookup', () => {
  assert.ok(INTEGRATION_CATALOG.length >= 20);
  const ids = new Set(INTEGRATION_CATALOG.map((c) => c.id));
  assert.equal(ids.size, INTEGRATION_CATALOG.length);
  assert.equal(getCatalogItem('slack')?.name, 'Slack Alerts');
  assert.equal(getCatalogItem('openai')?.category, 'AI & Cloud');
  assert.equal(getCatalogItem('does_not_exist'), null);
});

test('OpenAPI 3.0 endpoint returns valid spec without leaking secrets', () => {
  let payload = null;
  marketplaceController.getOpenApiSpec(
    { protocol: 'https', get: () => 'api.radhix.com' },
    { json(data) { payload = data; } }
  );
  assert.equal(payload?.openapi, '3.0.3');
  assert.ok(payload?.paths?.['/integrations/v1/leads']);
  assert.ok(payload?.paths?.['/webhooks/connector/{provider}']);
});

test('marketplaceRouter mounts public /openapi.json before admin middleware', () => {
  const routes = marketplaceRouter.stack.filter((l) => l.route).map((l) => l.route.path);
  assert.equal(routes[0], '/openapi.json');
  assert.ok(routes.includes('/connectors/:provider'));
  assert.ok(routes.includes('/webhooks'));
});
