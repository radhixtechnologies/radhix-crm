const express = require('express');
const router = express.Router();
const { protect, checkModuleAccess } = require('../middlewares/auth');
const leadFormController = require('../controllers/leadFormController');

// Public capture routes (no login required, used in website iframes)
router.get('/public/:id', leadFormController.getPublicForm);
router.post('/public/:id/submit', leadFormController.submitPublicForm);

// Protected routes for Sales CRM users
router.get('/', protect, checkModuleAccess('sales'), leadFormController.listForms);
router.post('/', protect, checkModuleAccess('sales'), leadFormController.createForm);
router.delete('/:id', protect, checkModuleAccess('sales'), leadFormController.deleteForm);

module.exports = router;

