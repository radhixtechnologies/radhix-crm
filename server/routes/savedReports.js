const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/savedReportController');

router.use(protect, checkModuleAccess('reports_analytics'));
router.route('/').get(ctrl.listReports).post(ctrl.createReport);
router.get('/:id/run', ctrl.runReport);
router.delete('/:id', ctrl.deleteReport);

module.exports = router;
