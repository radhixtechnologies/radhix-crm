const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/vaultController');

router.use(protect, authorize('super_admin', 'admin', 'finance_manager', 'hrm_admin', 'operations_manager'));
router.route('/').get(ctrl.listDocuments).post(ctrl.createDocument);
router.delete('/:id', ctrl.deleteDocument);

module.exports = router;
