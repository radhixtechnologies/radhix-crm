const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const c = require('../controllers/finance/gstItcController');

router.use(protect, checkModuleAccess('finance'));

router.get('/summary', c.getOverview);
router.get('/gstr3b/json', c.downloadGstr3bJson);
router.get('/invoices/:id/einvoice-payload', c.getEInvoicePayload);
router.patch('/invoices/:id/einvoice', c.updateInvoiceEInvoice);

router.get('/petty-cash', c.listPettyCash);
router.post('/petty-cash', c.createPettyCash);
router.patch('/petty-cash/:id/settle', c.settlePettyCash);
router.delete('/petty-cash/:id', c.deletePettyCash);

module.exports = router;
