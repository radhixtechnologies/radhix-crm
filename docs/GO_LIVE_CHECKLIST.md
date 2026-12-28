# Radhix CRM — Production Go-Live & Deployment Checklist

> **Current local status:** Offline unit tests, syntax checks, ESLint, and Vite production builds are executed locally. Live MongoDB, Meta Graph API, Razorpay webhook, and Playwright browser checks must be run against your staging/production environment after deploy.

## 1. Branch & Hostinger Deployment
1. Review uncommitted changes on `industry-based` and run final checks before committing.
2. Push `industry-based` and merge into `main` (the branch Hostinger deploys for `crm.radhix.com`).
3. Verify Hostinger Node.js build succeeds and frontend static assets (`client/dist`) are rebuilt with `npm run build`.
4. Confirm `/api/health` returns `200 OK` and MongoDB connects cleanly.

## 2. Required Production Environment Variables
Verify these keys exist in Hostinger / server `.env` (**never commit secrets**):
- `MONGODB_URI`, `JWT_SECRET`, `COOKIE_SECRET`
- `API_PUBLIC_URL=https://crm.radhix.com`
- `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_COMPANY_ID`
- `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_COMPANY_ID`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- *(Optional)* `META_PIXEL_ID`, `META_CAPI_ACCESS_TOKEN` (enables server-side conversion events on `deal.won`)
- *(Optional)* `GOOGLE_ADS_CONVERSION_WEBHOOK`

## 3. One-Time Live Data Fixes
1. **Backfill `Asset.company` for existing records:**
   ```bash
   node server/scripts/backfillAssetCompany.js
   node server/scripts/backfillAssetCompany.js --apply
   ```
   Review any `[SKIP]` assets and assign them to the right tenant company manually.
2. **Prashant Kumar / Real Estate Suite Fix:**
   - Open `Plans & Quotas` as Super Admin → edit Prashant Kumar's organization → uncheck `Real Estate` (or set `allowedSuites: []`) → Save.
   - Verify backend saves `company.industry = 'general'` and clears `Real Estate` from the sidebar after refresh.
   - Also check `localStorage` key `radhix_active_suite` is automatically cleared on reload.
3. **Subscription Expiry Check:**
   - Ensure active tenant organizations have a valid future `currentPeriodEnd` (date-only inputs now save as `23:59:59.999Z` so same-day expiry does not lock users out early).

## 4. Two-Tenant Isolation E2E Verification
Create two temporary workspaces (`DEMO-A` and `DEMO-B`):
1. In `DEMO-A`: create 1 Lead, 1 Follow-up (`Tomorrow`), 1 Deal (`closed-won`), 1 Invoice, 1 Asset, 1 Email Block Template, and 1 Reseller Sub-Account.
2. Log in as `DEMO-B` admin: confirm **zero** records from `DEMO-A` appear in UI or API responses (`/api/sales/leads`, `/api/deals`, `/api/finance/invoices`, `/api/launch-suite/risk-alerts`, `/api/launch-suite/reseller`, `/api/launch-suite/email-templates`).
3. Test public email tracking:
   - `GET /api/marketing/track/open/<emailId>` returns `200` `image/gif`.
   - `GET /api/marketing/track/click/<emailId>?u=javascript:alert(1)` returns `400`.
4. Test WhatsApp `/kb` bot simulator (`POST /api/launch-suite/kb-bot/test`) with a keyword from a published KB article.
5. Test Offline Queue: switch browser DevTools to `Offline`, queue a field update, switch back `Online`, verify toast confirms auto-sync.

## 5. Demo Data Cleanup
After live verification:
- Delete `DEMO-A` and `DEMO-B` via Super Admin `Plans & Quotas` or `Data Export & Demo` cleanup utility.
- Confirm `Recycle Bin` is emptied if test leads were soft-deleted.
- Run `GET /api/health` and inspect server logs for zero uncaught exceptions.
