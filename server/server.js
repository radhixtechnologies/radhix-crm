const express = require('express'); // Force restart - SMTP port fix
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const path = require('path');
const fs = require('fs');
const connectDB = require('./config/db');
const { startReminderCron } = require('./utils/reminderCron');
const { validateJwtSecret } = require('./utils/jwtSecret');
const migrateExpenseTypes = require('./utils/expenseTypeMigration');
const migrateTenantOwnershipBackfill = require('./utils/tenantBackfillMigration');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '.env') });
dotenv.config();
if (process.env.NODE_ENV !== 'production') {
  dotenv.config({ path: path.join(__dirname, '.env.local') });
}

const app = express();
app.use(require('./middlewares/requestMetrics'));
app.set('trust proxy', 1);
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      fontSrc: ["'self'", 'https:', 'data:'],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      imgSrc: ["'self'", 'https:', 'data:', 'blob:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
      scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", 'https:', "'unsafe-inline'"],
      connectSrc: ["'self'", 'https:', 'wss:', ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:5000', 'http://localhost:5173', 'ws://localhost:5173'])],
      frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
      upgradeInsecureRequests: [],
    },
  },
}));

// CORS Configuration
const allowedOrigins = [
  'http://localhost:5173',           // Local Vite dev server
  'http://localhost:5174',           // Local Vite dev server (alternative)
  'http://localhost:3000',           // Alternative local port
  'https://crm-1-481e.onrender.com', // Render frontend
  'https://crm.zynextro.com',        // Custom domain (if you have one for frontend)
  'https://crm.radhix.com',          // Radhix CRM live domain
  'https://radhix.com',              // Radhix main domain
  'http://crm.radhix.com',
  // Add more origins as needed
];

const configuredOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// CORS middleware with dynamic origin checking
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (like mobile apps, Postman, or curl)
    if (!origin) return callback(null, true);

    const isVercelOrigin = /^https:\/\/([a-z0-9-]+\.)*vercel\.app$/i.test(origin);
    const isRadhixOrigin = /^https?:\/\/([a-z0-9-]+\.)*radhix\.com$/i.test(origin);
    if (allowedOrigins.includes(origin) || configuredOrigins.includes(origin) || isVercelOrigin || isRadhixOrigin) {
      callback(null, true);
    } else {
      console.log(`⚠️  CORS blocked request from origin: ${origin}`);
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true, // Allow cookies and authentication headers
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-api-key', 'x-webhook-secret', 'x-connector-secret'],
}));

// Serve static files (uploads) - MUST be before routes
// Use root-level uploads folder, not server/uploads
const uploadsPath = path.join(__dirname, '..', 'uploads');
console.log(`[Server] ==========================================`);
console.log(`[Server] Static Files Configuration:`);
console.log(`[Server] __dirname: ${__dirname}`);
console.log(`[Server] Uploads path: ${uploadsPath}`);
console.log(`[Server] Serving /uploads -> ${uploadsPath}`);
console.log(`[Server] Uploads path exists: ${fs.existsSync(uploadsPath)}`);
console.log(`[Server] ==========================================`);

// Verify uploads directory exists
if (!fs.existsSync(uploadsPath)) {
  console.log(`[Server] Creating uploads directory: ${uploadsPath}`);
  fs.mkdirSync(uploadsPath, { recursive: true });
}

// Verify invoices subdirectory exists
const invoicesPath = path.join(uploadsPath, 'invoices');
if (!fs.existsSync(invoicesPath)) {
  console.log(`[Server] Creating invoices directory: ${invoicesPath}`);
  fs.mkdirSync(invoicesPath, { recursive: true });
}

// Verify exit-documents subdirectory exists
const exitDocsPath = path.join(uploadsPath, 'exit-documents');
if (!fs.existsSync(exitDocsPath)) {
  console.log(`[Server] Creating exit-documents directory: ${exitDocsPath}`);
  fs.mkdirSync(exitDocsPath, { recursive: true });
}

// Serve static files with proper headers
// IMPORTANT: This must be before any API routes to avoid conflicts
app.use('/uploads', (req, res, next) => {
  console.log(`[Static Files] Request for: ${req.path}`);
  console.log(`[Static Files] Full URL: ${req.protocol}://${req.get('host')}${req.originalUrl}`);
  next();
}, express.static(uploadsPath, {
  setHeaders: (res, filePath) => {
    console.log(`[Static Files] Serving file: ${filePath}`);
    // Set proper content type for PDFs
    if (filePath.endsWith('.pdf')) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="' + path.basename(filePath) + '"');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      console.log(`[Static Files] PDF headers set for: ${path.basename(filePath)}`);
    }
  },
  // Enable directory listing for debugging (disable in production)
  dotfiles: 'ignore',
  index: false,
  fallthrough: true, // Allow fallthrough to next middleware if file not found
}));

// Helper function to serve PDF files safely without leaking filesystem details
const serveInvoicePDF = (req, res) => {
  const filename = path.basename(req.params.filename || '');
  if (!filename || filename.includes('..')) {
    return res.status(400).json({ success: false, message: 'Invalid filename' });
  }
  const filePath = path.join(uploadsPath, 'invoices', filename);
  const altPath = path.join(__dirname, '..', 'uploads', 'invoices', filename);
  const finalPath = fs.existsSync(filePath) ? filePath : altPath;

  if (fs.existsSync(finalPath)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');

    res.sendFile(path.resolve(finalPath), (err) => {
      if (err) {
        console.error(`[PDF Route] Error sending file:`, err);
        if (!res.headersSent) {
          res.status(500).json({
            success: false,
            message: 'Error serving PDF file',
          });
        }
      }
    });
  } else {
    res.status(404).json({
      success: false,
      message: 'PDF file not found',
      filename,
    });
  }
};

// Direct PDF serving route as fallback (after static middleware)
// This will catch requests if express.static doesn't find the file
app.get('/uploads/invoices/:filename', serveInvoicePDF);

// Also handle /api/uploads/invoices/:filename for API-prefixed requests
app.get('/api/uploads/invoices/:filename', serveInvoicePDF);

// Body parsing middleware - must come before routes
app.use(
  '/api/webhooks/meta',
  express.raw({ type: 'application/json', limit: '1mb' }),
  require('./routes/metaLeadWebhook')
);
app.use(express.json({
  limit: '10mb',
  verify: (req, res, buf) => {
    if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/')) {
      req.rawBody = buf;
    }
  },
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Lightweight Gzip compression middleware using Node built-in zlib for fast API responses
const zlib = require('zlib');
app.use((req, res, next) => {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!acceptEncoding.includes('gzip')) return next();

  const originalJson = res.json.bind(res);
  res.json = function (body) {
    try {
      const jsonString = typeof body === 'string' ? body : JSON.stringify(body);
      // Only compress payloads larger than 1KB
      if (jsonString && jsonString.length >= 1024) {
        zlib.gzip(Buffer.from(jsonString), (err, buffer) => {
          if (err || !buffer) return originalJson(body);
          if (!res.headersSent) {
            res.setHeader('Content-Encoding', 'gzip');
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Vary', 'Accept-Encoding');
            res.setHeader('Content-Length', buffer.length);
            res.send(buffer);
          }
        });
        return res;
      }
    } catch {
      // Fallback
    }
    return originalJson(body);
  };
  next();
});

// Log requests for debugging
app.use((req, res, next) => {
  if (req.method === 'POST' || req.method === 'PUT') {
    console.log(`${req.method} ${req.path} - Content-Type: ${req.headers['content-type']}`);
  }
  next();
});

// Routes. Keep authentication available even when an optional module is incomplete.
const mountRoute = (path, routeFile) => {
  try {
    app.use(path, require(routeFile));
  } catch (error) {
    console.warn(`[Server] Skipping ${path}: ${error.message}`);
  }
};

mountRoute('/api/auth', './routes/auth');
mountRoute('/api/users', './routes/users');
// Keep profile lookup available while the larger employee module is repaired.
const employeeProfileAuth = require('./middlewares/auth').protect;
const employeeCreateAuth = require('./middlewares/auth');
const employeeProfileController = require('./controllers/employeeProfileController');
const employeeController = require('./controllers/employeeController');
app.get('/api/employees/me', employeeProfileAuth, employeeProfileController.getMyProfile);
app.post(
  '/api/employees',
  employeeCreateAuth.protect,
  employeeCreateAuth.checkModuleAccess('employee'),
  employeeCreateAuth.authorize('super_admin', 'admin', 'hrm_admin'),
  employeeController.createEmployee
);
mountRoute('/api/employees', './routes/employees');
mountRoute('/api/attendance', './routes/attendance');
mountRoute('/api/finance', './routes/finance');
mountRoute('/api/payroll', './routes/payroll');
mountRoute('/api/sales/dashboard', './routes/salesDashboard');
mountRoute('/api/sales', './routes/sales');
mountRoute('/api/institute', './routes/institute');
mountRoute('/api/real-estate', './routes/realEstate');
mountRoute('/api/construction', './routes/construction');
mountRoute('/api/healthcare', './routes/healthcare');
mountRoute('/api/automotive', './routes/automotive');
mountRoute('/api/travel', './routes/travel');
mountRoute('/api/manufacturing', './routes/manufacturing');
mountRoute('/api/restaurant', './routes/restaurant');
mountRoute('/api/salon', './routes/salon');
mountRoute('/api/retail', './routes/retail');
mountRoute('/api/gym', './routes/gym');
mountRoute('/api/projects', './routes/projects');
mountRoute('/api/daily-updates', './routes/dailyUpdates');
mountRoute('/api/approvals', './routes/approvals');
mountRoute('/api/announcements', './routes/announcements');
mountRoute('/api/hrm', './routes/hrm');
mountRoute('/api/analytics', './routes/analytics');
mountRoute('/api/dashboard', './routes/dashboard');
mountRoute('/api/notifications', './routes/notifications');
mountRoute('/api/team-chat', './routes/teamChat');
mountRoute('/api/reports', './routes/reports');
mountRoute('/api/performance', './routes/performance');
mountRoute('/api/search', './routes/search');
mountRoute('/api/inventory/products', './routes/products');
mountRoute('/api/contacts', './routes/contacts');
mountRoute('/api/campaigns', './routes/campaigns');
mountRoute('/api/marketing/track', './routes/emailTrackingPublic');
mountRoute('/api/marketing', './routes/marketing');
mountRoute('/api/launch-suite', './routes/launchSuite');
mountRoute('/api/vendor-portal', './routes/vendorPortal');
mountRoute('/api/public/vendor-portal', './routes/publicVendorPortal');
mountRoute('/api/tickets', './routes/tickets');
mountRoute('/api/calendar', './routes/calendar');
mountRoute('/api/activities', './routes/activities');
mountRoute('/api/deals', './routes/deals');
mountRoute('/api/pipeline-stages', './routes/pipelineStages');
mountRoute('/api/subscription', './routes/subscription');
mountRoute('/api/lead-forms', './routes/leadForms');
mountRoute('/api/branding', './routes/branding');
mountRoute('/api/workflows', './routes/workflows');
mountRoute('/api/branches', './routes/branches');
mountRoute('/api/integrations', './routes/integrations');
mountRoute('/api/webhooks/ai-call', './routes/aiWebhook');
mountRoute('/api/webhooks/leads', './routes/externalLeadWebhook');
mountRoute('/api/webhooks/whatsapp', './routes/whatsappWebhook');
mountRoute('/api/webhooks/razorpay', './routes/razorpayWebhook');
mountRoute('/api/public/quotations', './routes/publicQuotation');
mountRoute('/api/public/client-portal', './routes/publicClientPortal');
mountRoute('/api/public/contracts', './routes/publicContract');
mountRoute('/api/public/freelancer-form', './routes/publicFreelancerCapture');
mountRoute('/api/freelancers', './routes/freelancers');
mountRoute('/api/industry-automation', './routes/industryAutomation');
mountRoute('/api/realtime', './routes/realtime');
mountRoute('/api/field-visits', './routes/fieldVisits');
mountRoute('/api/sales-targets', './routes/salesTargets');
mountRoute('/api/payment-recovery', './routes/paymentRecovery');
mountRoute('/api/ai-copilot', './routes/aiCopilot');
mountRoute('/api/pos', './routes/pos');
mountRoute('/api/clinic-queue', './routes/clinicQueue');
mountRoute('/api/launch', './routes/launchOps');
mountRoute('/api/public/widget', './routes/publicWidget');
mountRoute('/api/marketplace', './routes/marketplace');
mountRoute('/api/webhooks/connector', './routes/publicConnectorWebhook');
mountRoute('/api/recycle-bin', './routes/recycleBin');
mountRoute('/api/attendance-regularizations', './routes/attendanceRegularization');
mountRoute('/api/finance/purchase-orders', './routes/purchaseOrders');
mountRoute('/api/finance/ledger', './routes/ledger');
mountRoute('/api/landing-pages', './routes/landingPages');
mountRoute('/api/drip-sequences', './routes/dripSequences');
mountRoute('/api/role-permissions', './routes/rolePermissions');
mountRoute('/api/saas-billing', './routes/saasBilling');
mountRoute('/api/finance/credit-notes', './routes/creditNotes');
mountRoute('/api/finance/recurring-invoices', './routes/recurringInvoices');
mountRoute('/api/meeting-scheduler', './routes/meetingScheduler');
mountRoute('/api/inventory/warehouses', './routes/warehouses');
mountRoute('/api/approval-rules', './routes/approvalRules');
mountRoute('/api/saved-reports', './routes/savedReports');
mountRoute('/api/customer-success', './routes/customerSuccess');
mountRoute('/api/kb', './routes/kb');
mountRoute('/api/finance/bank-reconciliation', './routes/bankReconciliation');
mountRoute('/api/finance/vendor-payables', './routes/vendorPayables');
mountRoute('/api/commissions', './routes/commissions');
mountRoute('/api/platform-admin', './routes/platformAdmin');
mountRoute('/api/inbox-tools', './routes/sharedInboxTools');
mountRoute('/api/custom-fields', './routes/customFields');
mountRoute('/api/saved-views', './routes/savedViews');
mountRoute('/api/data-center', './routes/dataCenter');
mountRoute('/api/referrals', './routes/referrals');
mountRoute('/api/marketing/roas', './routes/roas');
mountRoute('/api/finance/rfq', './routes/rfq');
mountRoute('/api/document-vault', './routes/vault');
mountRoute('/api/operations/service-jobs', './routes/serviceJobs');
mountRoute('/api/hrm/lms', './routes/lms');
mountRoute('/api/operations/delivery-challans', './routes/deliveryChallans');
mountRoute('/api/finance/billable-billing', './routes/billableBilling');
mountRoute('/api/finance/gst-itc', './routes/gstItc');
mountRoute('/api/sales/playbooks', './routes/salesPlaybooks');
mountRoute('/api/operations/grn-visitors', './routes/grnVisitors');
mountRoute('/api/hrm/statutory-loans', './routes/statutoryLoans');
mountRoute('/api/ecosystem', './routes/ecosystem');
mountRoute('/api/phase3', './routes/phase3');


const { createReadiness } = require('./utils/readiness');
app.get('/api/ready', createReadiness(require('mongoose').connection));

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'Radhix CRM API is running' });
});

// Serve built React frontend when present (e.g. single-host Node deployment)
const clientDistPath = path.join(__dirname, '..', 'client', 'dist');
const clientIndexPath = path.join(clientDistPath, 'index.html');
if (fs.existsSync(clientIndexPath)) {
  app.use(express.static(clientDistPath, { index: false }));
  app.get(/^(?!\/(?:api|uploads)(?:\/|$)).*/, (req, res) => {
    res.sendFile(clientIndexPath);
  });
}

// Note: Cron jobs are now started in startServer() function after server starts

// Error handling middleware (must be last)
const errorHandler = require('./utils/errorHandler');
app.use(errorHandler);

// Start server function
const startServer = async () => {
  try {
    validateJwtSecret();

    // Connect to database first - REQUIRED for the application to work
    console.log('Connecting to database...');
    try {
      await connectDB();
      console.log('✓ Database connected successfully');
    } catch (dbError) {
      console.error('✗ Database connection failed!');
      console.error('   Error:', dbError.message);
      console.error('   The server cannot start without a database connection.');
      console.error('   Please ensure MongoDB is running and MONGODB_URI is correct.');
      console.error('');
      console.error('   To fix this:');
      console.error('   1. Make sure MongoDB is installed and running');
      console.error('   2. Check your .env file has MONGODB_URI set correctly');
      console.error('   3. For local MongoDB: mongodb://localhost:27017/zynextro-crm');
      console.error('   4. For MongoDB Atlas: mongodb+srv://username:password@cluster.mongodb.net/database');
      console.error('');
      // Exit on DB failure - database is required for the application
      process.exit(1);
    }
    await require('./controllers/subscriptionController').ensureDefaultPlans();
    await migrateExpenseTypes();
    await migrateTenantOwnershipBackfill();

    // Get port and host from environment or use defaults
    const PORT = process.env.PORT || 5000;
    const HOST = process.env.HOST || '0.0.0.0';

    // Start server
    const server = app.listen(PORT, HOST, () => {
      console.log('========================================');
      console.log('✓ Server started successfully!');
      console.log(`✓ Server running on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
      console.log(`✓ API available at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/api`);
      console.log(`✓ Health check: http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}/api/health`);
      console.log('========================================');

      try {
        require('./jobs/databaseBackup').schedule(require('mongoose').connection.db);
      } catch {
        console.error('Backup scheduling failed. Check backup settings and directory access.');
      }

      // Start reminder cron job
      try {
        if (typeof startReminderCron === 'function') {
          startReminderCron();
          console.log('✓ Reminder cron job started');
        } else {
          console.warn('⚠ Warning: startReminderCron is not available');
        }
      } catch (cronError) {
        console.error('⚠ Warning: Failed to start reminder cron job:', cronError.message);
        console.error('   Server will continue without cron jobs');
      }

      // Start activity reminders cron job
      try {
        const cron = require('node-cron');
        const { wrapCronJob } = require('./utils/cronRegistry');
        const activityReminders = require('./jobs/activityReminders');
        const followUpReminders = require('./jobs/followUpReminders');
        const { sendSiteVisitReminders } = require('./controllers/realEstateController');

        // Run every 5 minutes to prevent continuous DB load
        cron.schedule('*/5 * * * *', wrapCronJob('activityReminders', '*/5 * * * *', activityReminders));
        console.log('✅ Activity reminders cron job started (runs every 5 minutes)');
        cron.schedule('*/15 * * * *', wrapCronJob('followUpReminders', '*/15 * * * *', followUpReminders));
        console.log('✅ Follow-up reminders cron job started (runs every 15 minutes)');
        const aiCallRetries = require('./jobs/aiCallRetries');
        cron.schedule('*/10 * * * *', wrapCronJob('aiCallRetries', '*/10 * * * *', aiCallRetries));
        console.log('✅ AI Call auto-retry scheduler started (runs every 10 minutes)');
        const leadSlaEscalation = require('./jobs/leadSlaEscalation');
        cron.schedule('*/15 * * * *', wrapCronJob('leadSlaEscalation', '*/15 * * * *', leadSlaEscalation));
        console.log('✅ Hot-Lead SLA escalation guard started (runs every 15 minutes)');
        const runIndustryRetentionReminders = require('./jobs/industryRetentionReminders');
        cron.schedule('0 10,16 * * *', wrapCronJob('industryRetention', '0 10,16 * * *', runIndustryRetentionReminders));
        console.log('✅ Industry retention & renewal reminders scheduled (10:00 & 16:00)');
        const runRecurringExpenses = require('./jobs/recurringExpenses');
        cron.schedule('0 2 * * *', wrapCronJob('recurringExpenses', '0 2 * * * IST', runRecurringExpenses), { timezone: 'Asia/Kolkata' });
        console.log('✅ Recurring expense generation scheduled (daily at 02:00 Asia/Kolkata)');
        cron.schedule('*/5 * * * *', wrapCronJob('realEstateSiteVisits', '*/5 * * * *', sendSiteVisitReminders));
        console.log('✅ Real Estate site visit reminders started (runs every 5 minutes)');
        const { processSubscriptionReminders } = require('./jobs/subscriptionReminders');
        cron.schedule('30 9 * * *', wrapCronJob('subscriptionReminders', '30 9 * * * IST', processSubscriptionReminders), { timezone: 'Asia/Kolkata' });
        console.log('✅ SaaS trial & renewal reminder job scheduled (daily at 09:30 Asia/Kolkata)');
        const runAssetRenewalReminders = require('./jobs/assetRenewalReminderJob');
        cron.schedule('30 10 * * *', wrapCronJob('assetRenewalReminders', '30 10 * * * IST', runAssetRenewalReminders), { timezone: 'Asia/Kolkata' });
        console.log('✅ Asset & AMC renewal reminder job scheduled (daily at 10:30 Asia/Kolkata)');
        const runMorningBriefing = require('./jobs/morningBriefingJob');
        cron.schedule('0 9 * * *', wrapCronJob('morningBriefing', '0 9 * * * IST', runMorningBriefing), { timezone: 'Asia/Kolkata' });
        console.log('✅ Founder morning briefing job scheduled (daily at 09:00 Asia/Kolkata)');
        const runPaymentRecovery = require('./jobs/paymentRecoveryJob');
        cron.schedule('0 11 * * *', wrapCronJob('paymentRecovery', '0 11 * * * IST', runPaymentRecovery), { timezone: 'Asia/Kolkata' });
        console.log('✅ Automated payment recovery drip scheduled (daily at 11:00 Asia/Kolkata)');
        const runAttendanceAutoClose = require('./jobs/attendanceAutoCloseJob');
        cron.schedule('59 23 * * *', wrapCronJob('attendanceAutoClose', '59 23 * * * IST', runAttendanceAutoClose), { timezone: 'Asia/Kolkata' });
        console.log('✅ Nightly attendance auto-close guard scheduled (daily at 23:59 Asia/Kolkata)');
        const runRecurringInvoices = require('./jobs/recurringInvoiceJob');
        cron.schedule('30 8 * * *', wrapCronJob('recurringInvoices', '30 8 * * * IST', runRecurringInvoices), { timezone: 'Asia/Kolkata' });
        console.log('✅ Recurring client invoice generator scheduled (daily at 08:30 Asia/Kolkata)');
        const runSavedReportDigest = require('./jobs/savedReportDigestJob');
        cron.schedule('0 8 * * *', wrapCronJob('savedReportDigest', '0 8 * * * IST', runSavedReportDigest), { timezone: 'Asia/Kolkata' });
        console.log('✅ Custom report email digest scheduled (daily at 08:00 Asia/Kolkata)');
        const runVaultExpiryReminders = require('./jobs/vaultExpiryReminderJob');
        cron.schedule('15 9 * * *', wrapCronJob('vaultExpiryReminders', '15 9 * * * IST', runVaultExpiryReminders), { timezone: 'Asia/Kolkata' });
        console.log('✅ Document e-Vault expiry alerts scheduled (daily at 09:15 Asia/Kolkata)');
        const runTicketSlaGuard = require('./jobs/ticketSlaGuardJob');
        cron.schedule('*/30 * * * *', wrapCronJob('ticketSlaGuard', '*/30 * * * *', runTicketSlaGuard));
        console.log('✅ Business-hours Ticket SLA breach guard started (every 30 minutes)');
      } catch (cronError) {
        console.error('⚠ Warning: Failed to start activity/follow-up reminder cron:', cronError.message);
        console.error('   Server will continue without activity or follow-up reminders');
      }

      // Start cron jobs if enabled
      if (process.env.ENABLE_CRON_JOBS === 'true') {
        try {
          const { leaveAccrualJob, resetLeaveBalancesJob } = require('./jobs/leaveAccrualJob');
          const { documentExpiryJob } = require('./jobs/documentExpiryJob');

          leaveAccrualJob.start();
          resetLeaveBalancesJob.start();
          documentExpiryJob.start();

          console.log('✓ Cron jobs started');
        } catch (cronError) {
          console.error('⚠ Warning: Failed to start cron jobs:', cronError.message);
          console.error('   Server will continue without cron jobs');
        }
      }
    });

    // Handle server errors
    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`✗ Error: Port ${PORT} is already in use`);
        console.error(`   Please use a different port or stop the process using port ${PORT}`);
        console.error(`   You can set PORT in .env file to use a different port`);
      } else {
        console.error('✗ Server error:', error);
      }
      process.exit(1);
    });

    // Handle process termination gracefully
    process.on('SIGTERM', () => {
      console.log('SIGTERM received, shutting down gracefully...');
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      console.log('\nSIGINT received, shutting down gracefully...');
      server.close(() => {
        console.log('Server closed');
        process.exit(0);
      });
    });

  } catch (error) {
    console.error('✗ Failed to start server:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
    });
    process.exit(1);
  }
};

// Start the server
startServer();
