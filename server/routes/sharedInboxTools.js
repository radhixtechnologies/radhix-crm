const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const ctrl = require('../controllers/sharedInboxToolsController');

router.use(protect);
router.route('/canned-replies').get(ctrl.listCannedReplies).post(ctrl.createCannedReply);
router.delete('/canned-replies/:id', ctrl.deleteCannedReply);
router.post('/summarize-call', ctrl.summarizeCall);

module.exports = router;
