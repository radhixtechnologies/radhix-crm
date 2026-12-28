const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const c = require('../controllers/operations/grnAndVisitorController');

router.use(protect, checkModuleAccess('operations'));

router.get('/overview', c.getOverview);
router.post('/grn', c.createGrn);
router.delete('/grn/:id', c.deleteGrn);

router.post('/visitors', c.checkInVisitor);
router.patch('/visitors/:id/checkout', c.checkOutVisitor);
router.delete('/visitors/:id', c.deleteVisitor);

router.post('/amc/schedule', c.scheduleAmcVisits);

module.exports = router;
