const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/approvalRuleController');

router.use(protect, authorize('super_admin', 'admin', 'hrm_admin', 'finance_manager'));
router.route('/').get(ctrl.listRules).post(ctrl.createRule);
router.delete('/:id', ctrl.deleteRule);

module.exports = router;
