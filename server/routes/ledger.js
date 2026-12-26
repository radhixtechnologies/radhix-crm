const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/finance/ledgerController');

router.use(protect, checkModuleAccess('finance'));
router.get('/', controller.getLedger);

module.exports = router;
