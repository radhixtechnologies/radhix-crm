const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/sales/salesTargetController');

router.use(protect, checkModuleAccess('sales'));

router.get('/', controller.getTargetsAndLeaderboard);
router.post('/', controller.upsertSalesTarget);
router.get('/morning-briefing', controller.getMorningBriefing);
router.put('/morning-briefing/settings', controller.updateBriefingSettings);
router.post('/morning-briefing/send-now', controller.sendMorningBriefingNow);

module.exports = router;
