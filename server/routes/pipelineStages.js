const express = require('express');
const router = express.Router();
const pipelineStageController = require('../controllers/pipelineStageController');
const { protect, checkModuleAccess } = require('../middlewares/auth');

// All routes require authentication and sales module access
router.use(protect, checkModuleAccess('sales'));

// Pipeline stage routes
router.get('/', pipelineStageController.getStages);
router.post('/', pipelineStageController.createStage);
router.put('/:id', pipelineStageController.updateStage);
router.delete('/:id', pipelineStageController.deleteStage);
router.patch('/reorder', pipelineStageController.reorderStages);

module.exports = router;
