const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess, authorize } = require('../middlewares/auth');
const c = require('../controllers/hrm/statutoryAndLoansController');

router.use(protect, checkModuleAccess('hrm'));

router.get('/overview', c.getOverview);
router.get('/statutory/export/pf-ecr', authorize('super_admin', 'admin', 'hrm_admin', 'accountant'), c.exportPfEcrCsv);

router.post('/loans', authorize('super_admin', 'admin', 'hrm_admin', 'accountant'), c.createLoan);
router.post('/loans/:id/deduct-emi', authorize('super_admin', 'admin', 'hrm_admin', 'accountant'), c.deductLoanEmi);
router.delete('/loans/:id', authorize('super_admin', 'admin', 'hrm_admin'), c.deleteLoan);

router.post('/shifts', authorize('super_admin', 'admin', 'hrm_admin'), c.createShift);
router.delete('/shifts/:id', authorize('super_admin', 'admin', 'hrm_admin'), c.deleteShift);

module.exports = router;
