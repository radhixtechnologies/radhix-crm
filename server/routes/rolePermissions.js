const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middlewares/auth');
const controller = require('../controllers/rolePermissionController');

router.use(protect, authorize('super_admin', 'admin'));

router.get('/', controller.listRoles);
router.get('/users', controller.listUsersForOverrides);
router.get('/user/:userId', controller.getUserOverrides);
router.put('/user/:userId', authorize('super_admin'), controller.updateUserOverrides);
router.put('/:id', authorize('super_admin'), controller.updateRolePermissions);

module.exports = router;
