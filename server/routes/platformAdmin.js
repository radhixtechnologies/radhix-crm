const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/platformAdminController');

router.use(protect);
router.get('/active-state', ctrl.getActiveState);

router.use(authorize('super_admin'));
router.route('/flags').get(ctrl.listFlags).post(ctrl.createFlag);
router.route('/flags/:id').patch(ctrl.updateFlag).delete(ctrl.deleteFlag);
router.route('/broadcasts').get(ctrl.listBroadcasts).post(ctrl.createBroadcast);
router.patch('/broadcasts/:id/toggle', ctrl.toggleBroadcast);
router.delete('/broadcasts/:id', ctrl.deleteBroadcast);

module.exports = router;
