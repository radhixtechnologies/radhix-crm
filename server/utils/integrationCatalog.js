// Single source of truth for the Plug-and-Play SaaS Integration Marketplace catalog.
// Every connector can be configured per-tenant with AES-256-GCM encrypted secrets.
const INTEGRATION_CATALOG = [
  // Automation & Instant Team Alerts
  {
    id: 'slack',
    name: 'Slack Alerts',
    category: 'Automation',
    mode: 'outbound',
    summary: 'Push instant notifications for new leads, won deals, and payments directly into a Slack channel.',
    docsHint: 'Create an Incoming Webhook URL inside Slack App Settings and paste it below.',
    fields: [
      { key: 'webhookUrl', label: 'Slack Incoming Webhook URL', type: 'secret', required: true, placeholder: 'https://hooks.slack.com/services/...' },
      { key: 'channelLabel', label: 'Channel Label (optional)', type: 'config', placeholder: '#sales-alerts' },
    ],
  },
  {
    id: 'discord',
    name: 'Discord Alerts',
    category: 'Automation',
    mode: 'outbound',
    summary: 'Send live sales leads & deal alerts straight into your Discord server channel.',
    docsHint: 'Server Settings → Integrations → Webhooks → Copy Webhook URL.',
    fields: [
      { key: 'webhookUrl', label: 'Discord Webhook URL', type: 'secret', required: true, placeholder: 'https://discord.com/api/webhooks/...' },
    ],
  },
  {
    id: 'teams',
    name: 'Microsoft Teams',
    category: 'Automation',
    mode: 'outbound',
    summary: 'Route CRM lead alerts and field visit updates to Microsoft Teams channels.',
    docsHint: 'Use a Teams Workflows Incoming Webhook URL.',
    fields: [
      { key: 'webhookUrl', label: 'Teams Webhook URL', type: 'secret', required: true, placeholder: 'https://...office.com/webhook/...' },
    ],
  },
  {
    id: 'google_sheets',
    name: 'Google Sheets Live Sync',
    category: 'Automation',
    mode: 'outbound',
    summary: 'Mirror every new CRM lead into a Google Sheet automatically via Apps Script Web App.',
    docsHint: 'Deploy a Google Apps Script doPost(e) Web App and paste the HTTPS URL.',
    fields: [
      { key: 'webhookUrl', label: 'Apps Script Web App URL', type: 'secret', required: true, placeholder: 'https://script.google.com/macros/s/.../exec' },
      { key: 'sheetName', label: 'Sheet Tab Name', type: 'config', placeholder: 'CRM Leads' },
    ],
  },

  // Lead Portals & Ads
  {
    id: 'google_ads',
    name: 'Google Ads Lead Forms',
    category: 'Leads & Ads',
    mode: 'inbound',
    summary: 'Capture Google Search & YouTube Lead Form submissions straight into your CRM pipeline.',
    docsHint: 'Paste the generated Inbound Webhook URL into Google Ads Lead Form Webhook delivery.',
    fields: [
      { key: 'webhookKey', label: 'Google Key / Verification Label', type: 'secret', required: false, placeholder: 'Optional Google Ads key' },
    ],
  },
  {
    id: 'linkedin_ads',
    name: 'LinkedIn Lead Gen',
    category: 'Leads & Ads',
    mode: 'inbound',
    summary: 'Sync B2B LinkedIn Lead Gen Form responses via Zapier/Make or direct webhook push.',
    docsHint: 'Use the Inbound Webhook URL with secret header x-connector-secret.',
    fields: [
      { key: 'accessToken', label: 'LinkedIn Access Token (optional)', type: 'secret', required: false, placeholder: 'AQV...' },
    ],
  },
  {
    id: '99acres',
    name: '99acres Lead Sync',
    category: 'Leads & Ads',
    mode: 'inbound',
    summary: 'Route property buyer inquiries from 99acres straight into Real Estate Buyer Leads.',
    docsHint: 'Share the Inbound Webhook URL with your 99acres API/push setup.',
    fields: [
      { key: 'apiKey', label: '99acres API Key', type: 'secret', required: false, placeholder: 'API key if provided' },
    ],
  },
  {
    id: 'magicbricks',
    name: 'MagicBricks / Housing',
    category: 'Leads & Ads',
    mode: 'inbound',
    summary: 'Instant push capture for MagicBricks & Housing.com property inquiries.',
    docsHint: 'Use the generated Inbound Webhook URL inside your portal push settings.',
    fields: [
      { key: 'apiKey', label: 'Portal API Key', type: 'secret', required: false, placeholder: 'Optional API key' },
    ],
  },
  {
    id: 'instagram_dm',
    name: 'Instagram DM / Messenger',
    category: 'Messaging',
    mode: 'inbound',
    summary: 'Route Meta Instagram DM & Facebook Messenger inquiries into Leads & WhatsApp workflows.',
    docsHint: 'Point Meta Messaging webhook to the Inbound Webhook URL below.',
    fields: [
      { key: 'pageAccessToken', label: 'Page Access Token', type: 'secret', required: true, placeholder: 'EAAG...' },
      { key: 'verifyToken', label: 'Verify Token', type: 'secret', required: false, placeholder: 'Custom verify token' },
    ],
  },

  // Cloud Telephony & SMS
  {
    id: 'exotel',
    name: 'Exotel Cloud Telephony',
    category: 'Telephony & SMS',
    mode: 'inbound',
    summary: 'Turn missed calls into CRM leads automatically and connect click-to-call credentials.',
    docsHint: 'Set Exotel Passthru/Webhook URL to the generated Inbound Webhook URL.',
    fields: [
      { key: 'sid', label: 'Exotel Account SID', type: 'config', placeholder: 'your_sid' },
      { key: 'callerId', label: 'ExoPhone / Virtual Number', type: 'config', placeholder: '080XXXXXXXX' },
      { key: 'apiKey', label: 'Exotel API Key', type: 'secret', required: true, placeholder: 'API Key' },
      { key: 'apiToken', label: 'Exotel API Token', type: 'secret', required: true, placeholder: 'API Token' },
    ],
  },
  {
    id: 'twilio',
    name: 'Twilio Voice & SMS',
    category: 'Telephony & SMS',
    mode: 'inbound',
    summary: 'Global click-to-call, SMS notifications & missed-call webhook lead capture.',
    docsHint: 'Configure your Twilio number webhook to POST to the Inbound Webhook URL.',
    fields: [
      { key: 'accountSid', label: 'Account SID', type: 'config', placeholder: 'ACxxxxxxxx...' },
      { key: 'fromNumber', label: 'Twilio From Number', type: 'config', placeholder: '+1...' },
      { key: 'authToken', label: 'Auth Token', type: 'secret', required: true, placeholder: 'Twilio Auth Token' },
    ],
  },
  {
    id: 'knowlarity',
    name: 'Knowlarity / MyOperator',
    category: 'Telephony & SMS',
    mode: 'inbound',
    summary: 'Capture IVR & missed-call inquiries into CRM leads with automatic round-robin assignment.',
    docsHint: 'Set your IVR After-Call Webhook URL to the generated Inbound Webhook URL.',
    fields: [
      { key: 'virtualNumber', label: 'IVR Virtual Number', type: 'config', placeholder: '+91...' },
      { key: 'apiKey', label: 'API Key / Token', type: 'secret', required: true, placeholder: 'Vendor API key' },
    ],
  },
  {
    id: 'msg91',
    name: 'MSG91 / Fast2SMS (India DLT)',
    category: 'Telephony & SMS',
    mode: 'outbound',
    summary: 'Store DLT-approved transactional SMS credentials for OTP & appointment alerts.',
    docsHint: 'Enter your MSG91 Auth Key, Sender ID & DLT Template ID.',
    fields: [
      { key: 'senderId', label: 'DLT Sender ID', type: 'config', placeholder: 'RADHIX' },
      { key: 'templateId', label: 'Default Template ID', type: 'config', placeholder: '12071...' },
      { key: 'authKey', label: 'Auth / API Key', type: 'secret', required: true, placeholder: 'MSG91 Auth Key' },
    ],
  },

  // Payments & Commerce
  {
    id: 'stripe',
    name: 'Stripe (Global Payments)',
    category: 'Payments & Commerce',
    mode: 'inbound',
    summary: 'Accept international USD/EUR/GBP payments & log webhook payment events.',
    docsHint: 'Set Stripe Webhook URL to the Inbound Webhook URL below.',
    fields: [
      { key: 'publishableKey', label: 'Publishable Key', type: 'config', placeholder: 'pk_live_...' },
      { key: 'secretKey', label: 'Secret Key', type: 'secret', required: true, placeholder: 'sk_live_...' },
      { key: 'webhookSecret', label: 'Webhook Signing Secret', type: 'secret', required: false, placeholder: 'whsec_...' },
    ],
  },
  {
    id: 'cashfree',
    name: 'Cashfree / PhonePe PG',
    category: 'Payments & Commerce',
    mode: 'inbound',
    summary: 'Alternative Indian payment gateway keys & webhook capture for multi-gateway setups.',
    docsHint: 'Configure payment webhook callbacks to the Inbound Webhook URL.',
    fields: [
      { key: 'appId', label: 'App ID / Merchant ID', type: 'config', placeholder: 'Merchant / App ID' },
      { key: 'secretKey', label: 'Secret Key / Salt Key', type: 'secret', required: true, placeholder: 'Secret Key' },
    ],
  },
  {
    id: 'shopify',
    name: 'Shopify Store Sync',
    category: 'Payments & Commerce',
    mode: 'inbound',
    summary: 'Convert Shopify orders & customer signups into CRM leads & orders automatically.',
    docsHint: 'Shopify Admin → Notifications → Webhooks → Order creation → paste Inbound URL.',
    fields: [
      { key: 'storeDomain', label: 'Store Domain', type: 'config', placeholder: 'mystore.myshopify.com' },
      { key: 'adminAccessToken', label: 'Admin API Access Token', type: 'secret', required: true, placeholder: 'shpat_...' },
    ],
  },
  {
    id: 'shiprocket',
    name: 'Shiprocket Logistics',
    category: 'Payments & Commerce',
    mode: 'outbound',
    summary: 'Store Shiprocket credentials for dispatch updates & tracking automation.',
    docsHint: 'Create an API user inside Shiprocket → Settings → API.',
    fields: [
      { key: 'apiEmail', label: 'API User Email', type: 'config', placeholder: 'api@yourstore.com' },
      { key: 'apiPassword', label: 'API User Password', type: 'secret', required: true, placeholder: 'API password' },
    ],
  },

  // AI & Cloud Infrastructure
  {
    id: 'openai',
    name: 'OpenAI (GPT Copilot)',
    category: 'AI & Cloud',
    mode: 'outbound',
    summary: 'Plug in your OpenAI key for live connectivity check & future generative AI summaries.',
    docsHint: 'Get your API key from platform.openai.com/api-keys.',
    fields: [
      { key: 'model', label: 'Preferred Model', type: 'config', placeholder: 'gpt-4o-mini' },
      { key: 'apiKey', label: 'OpenAI API Key', type: 'secret', required: true, placeholder: 'sk-...' },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini AI',
    category: 'AI & Cloud',
    mode: 'outbound',
    summary: 'Plug in your Google AI Studio key for live connectivity check & AI workflows.',
    docsHint: 'Generate a key in Google AI Studio (aistudio.google.com).',
    fields: [
      { key: 'model', label: 'Preferred Model', type: 'config', placeholder: 'gemini-2.0-flash' },
      { key: 'apiKey', label: 'Gemini API Key', type: 'secret', required: true, placeholder: 'AIza...' },
    ],
  },
  {
    id: 'google_calendar',
    name: 'Google Calendar & Meet',
    category: 'AI & Cloud',
    mode: 'outbound',
    summary: 'Store Google OAuth credentials for 2-way Calendar & automatic Meet links.',
    docsHint: 'Enable Google Calendar API in Google Cloud Console & paste OAuth credentials.',
    fields: [
      { key: 'clientId', label: 'OAuth Client ID', type: 'config', placeholder: 'xxxx.apps.googleusercontent.com' },
      { key: 'calendarId', label: 'Calendar ID', type: 'config', placeholder: 'primary' },
      { key: 'clientSecret', label: 'OAuth Client Secret', type: 'secret', required: true, placeholder: 'GOCSPX-...' },
    ],
  },
  {
    id: 's3_storage',
    name: 'AWS S3 / Cloudflare R2',
    category: 'AI & Cloud',
    mode: 'outbound',
    summary: 'Save tenant object-storage settings for unlimited scalable document vaults.',
    docsHint: 'Create an R2 or S3 bucket token with Read/Write permission.',
    fields: [
      { key: 'bucket', label: 'Bucket Name', type: 'config', placeholder: 'radhix-crm-uploads' },
      { key: 'region', label: 'Region', type: 'config', placeholder: 'auto / ap-south-1' },
      { key: 'endpoint', label: 'Endpoint URL (for R2)', type: 'config', placeholder: 'https://<id>.r2.cloudflarestorage.com' },
      { key: 'accessKeyId', label: 'Access Key ID', type: 'secret', required: true, placeholder: 'AKIA...' },
      { key: 'secretAccessKey', label: 'Secret Access Key', type: 'secret', required: true, placeholder: 'Secret key' },
    ],
  },
];

const getCatalogItem = (provider) =>
  INTEGRATION_CATALOG.find((item) => item.id === String(provider || '').toLowerCase()) || null;

module.exports = { INTEGRATION_CATALOG, getCatalogItem };
