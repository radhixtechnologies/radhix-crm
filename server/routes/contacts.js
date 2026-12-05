const express = require('express');
const router = express.Router();
const {
    getAllContacts,
    getContactById,
    createContact,
    updateContact,
    deleteContact,
    convertLeadToContact,
    addCommunication,
    addNote,
    getContactTimeline,
} = require('../controllers/contactController');
const { protect, authorize, checkModuleAccess, checkAnyModuleAccess } = require('../middlewares/auth');

router.use(protect);

// Allow Sales, Support, and Marketing users to read Contacts (e.g. Support ticket customer lookup)
router.get('/', checkAnyModuleAccess('sales', 'support', 'marketing'), getAllContacts);
router.get('/:id', checkAnyModuleAccess('sales', 'support', 'marketing'), getContactById);

// Enforce Sales module access for Contact mutations
router.use(checkModuleAccess('sales'));

// Contact CRUD routes
router.route('/')
    .post(createContact);

router.route('/:id')
    .put(updateContact)
    .delete(authorize('admin', 'super_admin'), deleteContact);

// Lead conversion
router.post('/convert-lead/:leadId', convertLeadToContact);

// Communication and notes
router.post('/:id/communication', addCommunication);
router.post('/:id/notes', addNote);

// Timeline
router.get('/:id/timeline', getContactTimeline);

module.exports = router;
