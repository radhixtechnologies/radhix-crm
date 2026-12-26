const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/customFieldController');

router.use(protect);
router.get('/', ctrl.listFields);
router.post('/', authorize('super_admin', 'admin'), ctrl.createField);
router.patch('/:id/toggle', authorize('super_admin', 'admin'), ctrl.toggleField);
router.delete('/:id', authorize('super_admin', 'admin'), ctrl.deleteField);

module.exports = router;
