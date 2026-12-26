const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const controller = require('../controllers/recycleBinController');

router.use(protect, authorize('super_admin', 'admin', 'sales_manager', 'hrm_admin', 'hrm_manager'));

router.get('/', controller.listDeletedItems);
router.post('/:type/:id/restore', controller.restoreItem);
router.delete('/:type/:id', authorize('super_admin', 'admin'), controller.permanentlyDeleteItem);

module.exports = router;
