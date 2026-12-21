# Radhix CRM — Production SaaS Launch Checklist

> **Security Rule:** Never store API keys, passwords, or secrets in Git. Set secrets only inside your Hostinger / hosting dashboard.

## 1. Git Branch & Deployment Alignment
- [ ] Review all local changes on branch `industry-based`.
- [ ] Merge into `main` (Hostinger builds and deploys `Branch: main`).
- [ ] Verify both deployments rebuild successfully:
  - **Frontend (`crm.radhix.com`):** Root `client`, Build `npm run build`, Output `dist`, Framework `Vite`.
  - **Backend (`api.radhix.com`):** Root `server`, Entry `server.js`, Build `None`, Framework `Express`.

## 2. Environment Variables Separation

### Frontend (`crm.radhix.com`) — ONLY these variables
- `VITE_API_URL=https://api.radhix.com/api`
- `VITE_SHOW_TESTING_NOTICE=false`
- Remove all secret keys (`MONGODB_URI`, `JWT_SECRET`, `EMAIL_PASS`, `META_*`, `WHATSAPP_*`, `RAZORPAY_*`) from the frontend app.

### Backend (`api.radhix.com`) — Core Required
- `NODE_ENV=production`
- `MONGODB_URI` (MongoDB Atlas connection string; whitelist server IP or restrict securely)
- `JWT_SECRET` (minimum 32+ random characters)
- `MFA_ENCRYPTION_KEY` (dedicated random key for 2FA/secret encryption)
- `FRONTEND_URL=https://crm.radhix.com`
- `API_PUBLIC_URL=https://api.radhix.com`
- `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`
- `PLATFORM_COMPANY_NAME`, `PLATFORM_GSTIN`, `PLATFORM_SUPPORT_EMAIL`, `COMPANY_ADDRESS`
- `ENABLE_CRON_JOBS=true`

### Backend — Optional Integrations (Enable When Keys Ready)
- **Meta Lead Ads:** `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_PAGE_ID`, `META_PAGE_ACCESS_TOKEN`, `META_GRAPH_API_VERSION`, `META_COMPANY_ID`, `META_ALLOW_UNSIGNED=false`
- **WhatsApp Cloud API:** `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_COMPANY_ID`
- **Razorpay:** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **AI Calling (pick one):** `AI_CALL_PROVIDER` (`bolna` | `retell` | `vapi`) + corresponding provider keys & `AI_CALL_WEBHOOK_SECRET`
- **Cloud Storage (optional S3 / Cloudflare R2):** `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`

## 3. External Dashboard Verification
- [ ] **Razorpay KYC & Webhook:** Submit `/privacy`, `/terms`, `/refund-policy`, `/contact` URLs. Point webhook to `https://api.radhix.com/api/webhooks/razorpay`.
- [ ] **Meta App Review:** Submit `/privacy` and `/data-deletion`. Point Leadgen webhook to `https://api.radhix.com/api/webhooks/meta-leads` (and subscribe the Page).
- [ ] **SMTP Deliverability:** Configure SPF & DKIM DNS records for your sending domain; run **Test SMTP** inside `/super-admin/ops-health`.
- [ ] **MongoDB Atlas:** Enable automated daily snapshots and confirm ping latency inside `/super-admin/ops-health`.

## 4. Smoke Test After Go-Live
- [ ] Visit `https://crm.radhix.com/` (logged out) → Public Landing Page renders cleanly.
- [ ] Submit `/book-demo` form → Lead arrives in Super Admin workspace with live SSE popup.
- [ ] Visit `/pricing` → Live subscription plans load from database.
- [ ] Log in as Tenant Admin → Open `/settings/setup-wizard`, test **Load Sample Demo Data**, verify Leads/Deals/Invoices, then **Clear Sample Data**.
- [ ] Log in as Super Admin → Open `/super-admin/ops-health` → MongoDB `CONNECTED`, SSE active, cron jobs registered, webhook logs visible.
- [ ] Test Freelancer login redirect → lands strictly on `/freelancer`.
- [ ] Verify `/login`, `/sales/leads`, `/pricing`, and hard browser refresh (`F5`) return `200 OK` (no `Cannot GET /login`).
