const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const ctrl = require('../controllers/roasController');

router.use(protect, checkModuleAccess('marketing'));
router.route('/').get(ctrl.getOverview).post(ctrl.createEntry);
router.delete('/:id', ctrl.deleteEntry);

module.exports = router;
