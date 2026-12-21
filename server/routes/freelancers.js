const express = require('express');
const router = express.Router();
const { protect } = require('../middlewares/auth');
const { uploadDocument } = require('../utils/upload');
const ctrl = require('../controllers/sales/freelancerController');

router.use(protect);

// Self-service Freelancer Portal routes (strictly own profile)
router.get('/me/dashboard', ctrl.getMyDashboard);
router.get('/me/leads', ctrl.getMyLeads);
router.post('/me/leads', ctrl.addMyLead);
router.post('/me/leads/import', ctrl.importMyLeads);
router.post('/me/leads/:leadId/update', ctrl.updateMyLead);
router.post('/me/documents', uploadDocument, ctrl.uploadMyDocument);
router.put('/me/bank-details', ctrl.updateMyBankDetails);

// Admin / Manager routes (static routes before :id)
router.get('/approvals/pending', ctrl.getPendingApprovals);
router.post('/approvals/:leadId', ctrl.reviewLeadCommission);
router.post('/bulk/assign-leads', ctrl.assignLeadsToFreelancer);

router.route('/')
  .get(ctrl.getFreelancers)
  .post(ctrl.createFreelancer);

router.route('/:id')
  .get(ctrl.getFreelancer)
  .put(ctrl.updateFreelancer)
  .delete(ctrl.deleteFreelancer);

router.post('/:id/reset-password', ctrl.resetFreelancerPassword);
router.post('/:id/assign-leads', ctrl.assignLeadsToFreelancer);
router.post('/:id/documents', uploadDocument, ctrl.uploadFreelancerDocument);
router.patch('/:id/documents/:docId/verify', ctrl.verifyFreelancerDocument);
router.delete('/:id/documents/:docId', ctrl.deleteFreelancerDocument);
router.post('/:id/create-nda', ctrl.createFreelancerNda);
router.post('/:id/payouts', ctrl.recordFreelancerPayout);

module.exports = router;
