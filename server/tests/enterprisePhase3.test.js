const test = require('node:test');
const assert = require('node:assert/strict');
const { computeExportAmounts, haversineMeters, evaluateGeoFence } = require('../controllers/phase3Controller');

test('Phase 3 router loads cleanly', () => {
  const router = require('../routes/phase3');
  assert.equal(typeof router, 'function');
});

test('computeExportAmounts handles LUT zero-rated and IGST-paid exports', () => {
  const lut = computeExportAmounts({ foreignAmount: 1000, exchangeRate: 84.5, supplyType: 'lut_zero_rated' });
  assert.equal(lut.inrEquivalent, 84500);
  assert.equal(lut.igstAmount, 0);

  const taxed = computeExportAmounts({ foreignAmount: 1000, exchangeRate: 84, supplyType: 'igst_paid', igstRate: 18 });
  assert.equal(taxed.inrEquivalent, 84000);
  assert.equal(taxed.igstAmount, 15120);
});

test('haversineMeters and evaluateGeoFence accurately detect inside/outside radius', () => {
  const zone = { lat: 19.076, lng: 72.8777, radiusMeters: 150 };
  const inside = evaluateGeoFence({ userLat: 19.0765, userLng: 72.8777, zone });
  assert.equal(inside.inside, true);
  assert.ok(inside.distanceMeters < 100);

  const outside = evaluateGeoFence({ userLat: 19.086, userLng: 72.8877, zone });
  assert.equal(outside.inside, false);
  assert.ok(haversineMeters(19.076, 72.8777, 19.086, 72.8877) > 1000);
});
