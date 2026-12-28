const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const controller = require('../controllers/rolePermissionController');

router.use(protect, authorize('super_admin', 'admin'));

router.get('/', controller.listRoles);
router.put('/:id', authorize('super_admin'), controller.updateRolePermissions);

module.exports = router;
