const express = require('express');
const router = express.Router();
const workflowController = require('../controllers/workflowController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect, authorize('super_admin', 'admin', 'sales_manager'));

router.get('/', workflowController.getWorkflows);
router.post('/', workflowController.createWorkflow);
router.put('/:id/toggle', workflowController.toggleWorkflow);
router.delete('/:id', workflowController.deleteWorkflow);

module.exports = router;

