const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/sales/fieldVisitController');

router.use(protect, checkModuleAccess('sales'));

router.get('/', controller.getFieldVisits);
router.get('/export/csv', controller.exportFieldVisitsCsv);
router.post('/check-in', controller.checkInVisit);
router.post('/:id/check-out', controller.checkOutVisit);

module.exports = router;
