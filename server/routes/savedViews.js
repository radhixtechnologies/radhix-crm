const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const ctrl = require('../controllers/savedViewController');

router.use(protect);
router.route('/').get(ctrl.listViews).post(ctrl.createView);
router.patch('/:id/pin', ctrl.togglePin);
router.delete('/:id', ctrl.deleteView);

module.exports = router;
