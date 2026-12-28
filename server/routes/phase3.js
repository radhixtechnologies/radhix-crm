const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const c = require('../controllers/phase3Controller');

router.use(protect);

// Export / LUT Multi-Currency Invoices
router.get('/export-invoices', c.listExportInvoices);
router.post('/export-invoices', authorize('super_admin', 'admin', 'accountant', 'finance_manager'), c.createExportInvoice);
router.patch('/export-invoices/:id/status', authorize('super_admin', 'admin', 'accountant', 'finance_manager'), c.updateExportInvoiceStatus);
router.delete('/export-invoices/:id', authorize('super_admin', 'admin', 'finance_manager'), c.deleteExportInvoice);

// Social Media Content Calendar
router.get('/social-posts', c.listSocialPosts);
router.post('/social-posts', c.createSocialPost);
router.patch('/social-posts/:id/status', c.updateSocialPostStatus);
router.delete('/social-posts/:id', authorize('super_admin', 'admin', 'marketing_manager'), c.deleteSocialPost);

// Geo-Fence Attendance Zones & Asset QR Audit
router.get('/geo-assets/overview', c.getGeoAndAssetOverview);
router.post('/geo-assets/zones', authorize('super_admin', 'admin', 'hrm_admin'), c.createGeoZone);
router.post('/geo-assets/verify-punch', c.verifyGeoPunch);
router.delete('/geo-assets/zones/:id', authorize('super_admin', 'admin', 'hrm_admin'), c.deleteGeoZone);
router.post('/geo-assets/audits', c.recordAssetAudit);

module.exports = router;
