const express = require('express');
const router = express.Router();
const {
  getPortalByToken,
  createPortalTicket,
  submitTicketCsat,
} = require('../controllers/sales/clientPortalController');

router.get('/:token', getPortalByToken);
router.post('/:token/tickets', createPortalTicket);
router.post('/:token/csat', submitTicketCsat);

module.exports = router;
