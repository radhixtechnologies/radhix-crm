const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/sales/aiCopilotController');

router.use(protect, checkModuleAccess('sales'));

router.get('/lead-scores', controller.getLeadScores);
router.post('/ask', controller.askBusinessCopilot);
router.post('/draft', controller.generateSmartDraft);

module.exports = router;
