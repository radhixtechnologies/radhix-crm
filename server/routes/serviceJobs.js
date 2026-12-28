const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const ctrl = require('../controllers/serviceJobController');

router.use(protect, authorize('super_admin', 'admin', 'operations_manager', 'sales_manager', 'employee', 'sales_employee'));
router.route('/').get(ctrl.listJobs).post(ctrl.createJob);
router.patch('/:id/checklist', ctrl.toggleChecklistItem);
router.post('/:id/otp/generate', ctrl.generateCompletionOtp);
router.post('/:id/otp/verify', ctrl.verifyOtpAndComplete);
router.delete('/:id', ctrl.deleteJob);

module.exports = router;
