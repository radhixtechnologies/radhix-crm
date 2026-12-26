const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const controller = require('../controllers/dripSequenceController');

router.use(protect, checkModuleAccess('marketing'));

router.route('/')
  .get(controller.listSequences)
  .post(controller.createSequence);

router.patch('/:id/toggle', controller.toggleSequence);
router.delete('/:id', controller.deleteSequence);

module.exports = router;
