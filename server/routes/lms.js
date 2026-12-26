const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/hrm/lmsController');

router.use(protect);
router.get('/', ctrl.getOverview);
router.post('/', authorize('super_admin', 'admin', 'hrm_admin'), ctrl.createCourse);
router.post('/:id/submit', ctrl.submitQuiz);
router.delete('/:id', authorize('super_admin', 'admin', 'hrm_admin'), ctrl.deleteCourse);

module.exports = router;
