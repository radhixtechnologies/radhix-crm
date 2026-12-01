const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const branchController = require('../controllers/branchController');

router.use(protect);

router.get('/', authorize('super_admin', 'admin', 'hrm_admin', 'sales_manager', 'finance_manager', 'operations_manager'), branchController.getBranches);
router.post('/', authorize('super_admin', 'admin'), branchController.createBranch);
router.put('/:id', authorize('super_admin', 'admin'), branchController.updateBranch);
router.delete('/:id', authorize('super_admin', 'admin'), branchController.deleteBranch);

module.exports = router;

