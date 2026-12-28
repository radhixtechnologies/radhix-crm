const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');

// Lead controllers
const {
  getLeads,
  getLeadOwners,
  getLead,
  createLead,
  updateLead,
  deleteLead,
  assignLead,
  addNote,
  changeStatus,
  addCommunication,
  convertLead,
  bulkAssignLeads,
  bulkUpdateStatus,
  bulkDeleteLeads,
} = require('../controllers/sales/leadController');

// Lead Import controllers
const {
  downloadLeadTemplate,
  previewLeads,
  importLeads,
  previewTextLeads,
  importTextLeads,
  exportLeads,
} = require('../controllers/sales/leadImportController');

// Meta Ads Integration controllers
const {
  getMetaConfig,
  getMetaDiagnostics,
  syncMetaLeadsNow,
  createMetaTestLead,
} = require('../controllers/sales/metaIntegrationController');

// Daily Sales Activity Tracker controller
const {
  getDailySalesActivity,
  exportDailySalesActivityCsv,
} = require('../controllers/sales/dailyActivityController');

const studentController = require('../controllers/institute/studentController');


const { uploadDocument } = require('../utils/upload');

// Client controllers
const {
  getClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
  bulkDeleteClients,
  addContact,
  addNote: addClientNote,
  uploadClientDocument,
  deleteClientDocument,
  addClientAsset,
  updateClientAsset,
  deleteClientAsset,
  recordClientPayment,
} = require('../controllers/sales/clientController');

// Deal controllers
const {
  getDeals,
  getDeal,
  createDeal,
  updateDeal,
  deleteDeal,
  changeStage,
  convertDealToClient,
  addNote: addDealNote,
} = require('../controllers/sales/dealController');

// Proposal controllers
const {
  getProposals,
  getProposal,
  createProposal,
  updateProposal,
  downloadProposal,
  emailProposal,
  convertToInvoice,
  deleteProposal,
} = require('../controllers/sales/proposalController');

// Quotation controllers
const {
  getQuotations,
  getQuotation,
  createQuotation,
  updateQuotation,
  sendQuotation,
  createQuotationRevision,
  deleteQuotation,
  generatePDF,
} = require('../controllers/sales/quotationController');

// Follow-up controllers
const {
  getFollowUps,
  getFollowUpsSummary,
  exportFollowUpsCsv,
  getFollowUpAssignees,
  getFollowUp,
  scheduleFollowUp,
  updateFollowUp,
  deleteFollowUp,
} = require('../controllers/sales/followupController');

// Dashboard controllers
const {
  getDashboardStats
} = require('../controllers/sales/dashboardController');

// Multer configuration for file uploads
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { getCompanyId, getTenantUploadDirectory, withTenantStorageQuota } = require('../utils/tenantStorage');
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, callback) => {
      try {
        const directory = getTenantUploadDirectory(getCompanyId(req), 'imports');
        fs.mkdirSync(directory, { recursive: true });
        callback(null, directory);
      } catch (error) {
        callback(error);
      }
    },
    filename: (req, file, callback) => {
      const extension = path.extname(file.originalname).toLowerCase();
      callback(null, `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${extension}`);
    },
  }),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  }
});
const uploadLeadImport = withTenantStorageQuota(upload.single('file'));

// Protect all routes - require authentication
router.use(protect);

const assistant = require('../services/salesAssistant');
router.post('/assistant/draft', checkModuleAccess('sales'), require('express-rate-limit').rateLimit({
  windowMs: 60000, limit: 8, keyGenerator: req => String(req.user._id),
}), async (req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    const text = await assistant.generate(req.body);
    res.json({ success: true, text });
  } catch (error) {
    const code = [400, 503].includes(error.statusCode) ? error.statusCode : 502;
    res.status(code).json({ success: false, message: 'Draft unavailable. Use the local template.' });
  }
});
// NOTE: Module access check removed from global - applied per route group below

// Lead Import routes - Must come BEFORE /leads/:id to avoid route conflicts
router.get('/leads/import/template', checkModuleAccess('sales'), downloadLeadTemplate);
router.get('/leads/export/csv', checkModuleAccess('sales'), exportLeads);
router.post('/leads/import/preview', checkModuleAccess('sales'), uploadLeadImport, previewLeads);
router.post('/leads/import/text/preview', checkModuleAccess('sales'), previewTextLeads);
router.post('/leads/import/text', checkModuleAccess('sales'), importTextLeads);
router.post('/leads/import', checkModuleAccess('sales'), uploadLeadImport, importLeads);
router.get('/lead-owners', checkModuleAccess('sales'), getLeadOwners);

// Meta Ads Integration routes
router.get('/meta-integration/config', checkModuleAccess('sales'), getMetaConfig);
router.get('/meta-integration/diagnostics', checkModuleAccess('sales'), getMetaDiagnostics);
router.post('/meta-integration/sync-now', checkModuleAccess('sales'), syncMetaLeadsNow);
router.post('/meta-integration/test-lead', checkModuleAccess('sales'), createMetaTestLead);

const {
  getAiCallingConfig,
  updateAiCallingConfig,
  testAiCallingConnection,
  getAiCallLogs,
  triggerLeadAiCall,
  bulkTriggerAiCalls,
  simulateCallWebhookResult,
} = require('../controllers/sales/aiCallingController');

// AI Voice Calling routes
router.get('/ai-calling/config', checkModuleAccess('sales'), getAiCallingConfig);
router.put('/ai-calling/config', checkModuleAccess('sales'), updateAiCallingConfig);
router.post('/ai-calling/test-connection', checkModuleAccess('sales'), testAiCallingConnection);
router.get('/ai-calling/calls', checkModuleAccess('sales'), getAiCallLogs);
router.post('/ai-calling/calls/:callId/simulate-complete', checkModuleAccess('sales'), simulateCallWebhookResult);

// Smart Lead Routing & External Portal Webhooks
const {
  getLeadRoutingConfig,
  updateLeadRoutingConfig,
  simulateExternalLeadWebhook,
} = require('../controllers/sales/leadRoutingController');
router.get('/lead-routing/config', checkModuleAccess('sales'), getLeadRoutingConfig);
router.put('/lead-routing/config', checkModuleAccess('sales'), updateLeadRoutingConfig);
router.post('/lead-routing/test-webhook', checkModuleAccess('sales'), simulateExternalLeadWebhook);

// Bulk Lead operations
router.put('/leads/bulk/assign', checkModuleAccess('sales'), bulkAssignLeads);
router.put('/leads/bulk/status', checkModuleAccess('sales'), bulkUpdateStatus);
router.post('/leads/bulk/delete', checkModuleAccess('sales'), bulkDeleteLeads);
router.post('/leads/bulk/ai-call', checkModuleAccess('sales'), bulkTriggerAiCalls);

// Lead routes - Accessible only to Sales module users
router.route('/leads')
  .get(checkModuleAccess('sales'), getLeads)
  .post(checkModuleAccess('sales'), createLead);

router.route('/leads/:id')
  .get(checkModuleAccess('sales'), getLead)
  .put(checkModuleAccess('sales'), updateLead)
  .delete(checkModuleAccess('sales'), deleteLead);

router.put('/leads/:id/assign', checkModuleAccess('sales'), assignLead);
router.post('/leads/:id/notes', checkModuleAccess('sales'), addNote);
router.put('/leads/:id/status', checkModuleAccess('sales'), changeStatus);
router.post('/leads/:id/communication', checkModuleAccess('sales'), addCommunication);
router.post('/leads/:id/ai-call', checkModuleAccess('sales'), triggerLeadAiCall);
router.post('/leads/:id/convert', checkModuleAccess('sales'), convertLead);
router.post('/leads/:id/enroll', checkModuleAccess('sales'), (req, res, next) => {
  req.body.inquiryId = req.params.id;
  return studentController.enrollStudent(req, res, next);
});


// Client routes - Admin only
router.post('/clients/bulk/delete', checkModuleAccess('sales'), bulkDeleteClients);

router.route('/clients')
  .get(checkModuleAccess('sales'), getClients)
  .post(checkModuleAccess('sales'), createClient);

router.route('/clients/:id')
  .get(checkModuleAccess('sales'), getClient)
  .put(checkModuleAccess('sales'), updateClient)
  .delete(checkModuleAccess('sales'), deleteClient);

router.post('/clients/:id/contacts', checkModuleAccess('sales'), addContact);
router.post('/clients/:id/notes', checkModuleAccess('sales'), addClientNote);
router.post('/clients/:id/documents', checkModuleAccess('sales'), uploadDocument, uploadClientDocument);
router.delete('/clients/:id/documents/:docId', checkModuleAccess('sales'), deleteClientDocument);
router.post('/clients/:id/assets', checkModuleAccess('sales'), addClientAsset);
router.put('/clients/:id/assets/:assetId', checkModuleAccess('sales'), updateClientAsset);
router.delete('/clients/:id/assets/:assetId', checkModuleAccess('sales'), deleteClientAsset);
router.post('/clients/:id/payments', checkModuleAccess('sales'), recordClientPayment);

// Client Self-Service Portal Link (Admin)
const clientPortalController = require('../controllers/sales/clientPortalController');
router.post('/clients/:id/portal-link', checkModuleAccess('sales'), clientPortalController.generatePortalLink);
router.delete('/clients/:id/portal-link', checkModuleAccess('sales'), clientPortalController.revokePortalLink);

// AMC, Domain & Hosting Renewals Engine
const renewalController = require('../controllers/sales/renewalController');
router.get('/renewals', checkModuleAccess('sales'), renewalController.getRenewals);
router.post('/renewals/:clientId/:assetId/create-invoice', checkModuleAccess('sales'), renewalController.createRenewalInvoice);
router.post('/renewals/:clientId/:assetId/send-reminder', checkModuleAccess('sales'), renewalController.sendRenewalReminder);
router.post('/renewals/:clientId/:assetId/mark-renewed', checkModuleAccess('sales'), renewalController.markAssetRenewed);

// Contracts, Agreements & e-Sign
const contractController = require('../controllers/sales/contractController');
router.get('/contracts/templates', checkModuleAccess('sales'), contractController.getTemplates);
router.route('/contracts')
  .get(checkModuleAccess('sales'), contractController.getContracts)
  .post(checkModuleAccess('sales'), contractController.createContract);
router.route('/contracts/:id')
  .put(checkModuleAccess('sales'), contractController.updateContract)
  .delete(checkModuleAccess('sales'), contractController.deleteContract);
router.post('/contracts/:id/share', checkModuleAccess('sales'), contractController.shareContract);

// Partner / Reseller Referral Tracker
const partnerController = require('../controllers/sales/partnerController');
router.route('/partners')
  .get(checkModuleAccess('sales'), partnerController.getPartners)
  .post(checkModuleAccess('sales'), partnerController.createPartner);
router.route('/partners/:id')
  .put(checkModuleAccess('sales'), partnerController.updatePartner)
  .delete(checkModuleAccess('sales'), partnerController.deletePartner);
router.post('/partners/:id/payouts', checkModuleAccess('sales'), partnerController.recordPartnerPayout);

// Deal routes - Admin only
router.route('/deals')
  .get(checkModuleAccess('sales'), getDeals)
  .post(checkModuleAccess('sales'), createDeal);

router.route('/deals/:id')
  .get(checkModuleAccess('sales'), getDeal)
  .put(checkModuleAccess('sales'), updateDeal)
  .delete(checkModuleAccess('sales'), deleteDeal);


router.put('/deals/:id/stage', checkModuleAccess('sales'), changeStage);
router.patch('/deals/:id/stage', checkModuleAccess('sales'), changeStage);
router.post('/deals/:id/convert-to-client', checkModuleAccess('sales'), convertDealToClient);
router.post('/deals/:id/notes', checkModuleAccess('sales'), addDealNote);

// Proposal routes - Admin only
router.route('/proposals')
  .get(checkModuleAccess('sales'), getProposals)
  .post(checkModuleAccess('sales'), createProposal);

router.route('/proposals/:id')
  .get(checkModuleAccess('sales'), getProposal)
  .put(checkModuleAccess('sales'), updateProposal)
  .delete(checkModuleAccess('sales'), deleteProposal);

router.post('/proposals/:id/generate-pdf', checkModuleAccess('sales'), downloadProposal);
router.post('/proposals/:id/email', checkModuleAccess('sales'), emailProposal);
router.post('/proposals/:id/convert-to-invoice', checkModuleAccess('sales'), convertToInvoice);

// Quotation routes
router.route('/quotations')
  .get(checkModuleAccess('sales'), getQuotations)
  .post(checkModuleAccess('sales'), createQuotation);

router.route('/quotations/:id')
  .get(checkModuleAccess('sales'), getQuotation)
  .put(checkModuleAccess('sales'), updateQuotation)
  .delete(checkModuleAccess('sales'), deleteQuotation);

router.post('/quotations/:id/send', checkModuleAccess('sales'), sendQuotation);
router.post('/quotations/:id/generate-pdf', checkModuleAccess('sales'), generatePDF);
const { shareQuotationLink, convertQuotationToInvoice } = require('../controllers/sales/quotationController');
router.post('/quotations/:id/share-link', checkModuleAccess('sales'), shareQuotationLink);
router.post('/quotations/:id/revision', checkModuleAccess('sales'), createQuotationRevision);
router.post('/quotations/:id/convert-to-invoice', checkModuleAccess('sales'), convertQuotationToInvoice);

// Follow-up routes
router.get('/followup-assignees', checkModuleAccess('sales'), getFollowUpAssignees);
router.route('/followups')
  .get(checkModuleAccess('sales'), getFollowUps)
  .post(checkModuleAccess('sales'), scheduleFollowUp);

router.get('/followups/summary', checkModuleAccess('sales'), getFollowUpsSummary);
router.get('/followups/export/csv', checkModuleAccess('sales'), exportFollowUpsCsv);

router.route('/followups/:id')
  .get(checkModuleAccess('sales'), getFollowUp)
  .put(checkModuleAccess('sales'), updateFollowUp)
  .delete(checkModuleAccess('sales'), deleteFollowUp);

// Dashboard Routes
router.get('/daily-activity/export/csv', checkModuleAccess('sales'), exportDailySalesActivityCsv);
router.get('/daily-activity', checkModuleAccess('sales'), getDailySalesActivity);
router.get('/dashboard/stats', checkModuleAccess('sales'), getDashboardStats);

module.exports = router;
