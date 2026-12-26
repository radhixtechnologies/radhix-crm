const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/attendanceRegularizationController');

router.use(protect, checkModuleAccess('employee'));

router.get('/', controller.listRegularizations);
router.post('/', controller.createRegularization);
router.patch('/:id/review', controller.reviewRegularization);

module.exports = router;
