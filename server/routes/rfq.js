const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/rfqController');

router.use(protect, checkModuleAccess('finance'));
router.route('/').get(ctrl.listRfqs).post(ctrl.createRfq);
router.post('/:id/quotes', ctrl.addQuote);
router.post('/:id/award/:quoteId', ctrl.awardQuote);
router.delete('/:id', ctrl.deleteRfq);

module.exports = router;
