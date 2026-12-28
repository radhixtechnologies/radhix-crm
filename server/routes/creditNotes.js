const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/creditNoteController');

router.use(protect, checkModuleAccess('finance'));
router.route('/').get(ctrl.listCreditNotes).post(ctrl.createCreditNote);
router.delete('/:id', ctrl.deleteCreditNote);

module.exports = router;
