/**
 * Offline-ready Playwright E2E Smoke Test Spec for Radhix CRM.
 * NOTE: Requires a live running app (`BASE_URL`, e.g., http://localhost:5173)
 * and Playwright installed (`npx playwright test client/e2e/smoke.spec.js`).
 */
const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';

async function checkPublicRoutes(page) {
  const routes = ['/', '/pricing', '/book-demo', '/status'];
  for (const route of routes) {
    await page.goto(`${BASE_URL}${route}`, { waitUntil: 'domcontentloaded' });
    const title = await page.title();
    if (!title || !title.includes('Radhix')) {
      throw new Error(`Unexpected title on ${route}: "${title}"`);
    }
  }
}

async function checkPricingRoiAndMatrix(page) {
  await page.goto(`${BASE_URL}/pricing`, { waitUntil: 'domcontentloaded' });
  await page.getByText('Compare Plan Capabilities').waitFor({ timeout: 5000 });
  await page.getByText('Interactive ROI Calculator').waitFor({ timeout: 5000 });
}

if (typeof require === 'function' && require.main === module) {
  console.log('Run this smoke spec with Playwright test runner against a live BASE_URL.');
}

module.exports = { checkPublicRoutes, checkPricingRoiAndMatrix };
