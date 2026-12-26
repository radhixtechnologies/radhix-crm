const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/finance/bankReconciliationController');

router.use(protect, checkModuleAccess('finance'));
router.get('/', ctrl.getOverview);
router.post('/import', ctrl.importStatement);
router.patch('/:id/match', ctrl.updateMatch);
router.delete('/:id', ctrl.deleteTransaction);

module.exports = router;
