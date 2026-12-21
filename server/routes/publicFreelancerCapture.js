const express = require('express');
const router = express.Router();
const { getPublicFreelancerForm, submitPublicFreelancerLead } = require('../controllers/sales/freelancerController');

router.get('/:code', getPublicFreelancerForm);
router.post('/:code', submitPublicFreelancerLead);

module.exports = router;
