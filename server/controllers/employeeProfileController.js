const mongoose = require('mongoose');
const Employee = require('../models/Employee');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const { getTenantCompanyId, getTenantUserAndEmployeeIds } = require('../utils/tenantHelper');

exports.getMyProfile = async (req, res) => {
  const employee = await ensureEmployeeForUser(req.user);
  const populatedEmployee = employee && await employee.populate([
    { path: 'user', select: 'name email avatar role' },
    { path: 'manager', select: 'employeeId user' },
  ]);

  if (!populatedEmployee) {
    return res.status(404).json({ success: false, message: 'Employee record not found' });
  }

  res.json({ success: true, data: populatedEmployee });
};

exports.getEmployeeProfile = async (req, res) => {
  const employeeId = req.params.id;
  if (!mongoose.Types.ObjectId.isValid(employeeId)) {
    return res.status(404).json({ success: false, message: 'Employee record not found' });
  }

  const employee = await Employee.findOne({ _id: employeeId, deletedAt: null })
    .populate('user', 'name email avatar role company')
    .populate('manager', 'employeeId user');

  if (!employee) {
    return res.status(404).json({ success: false, message: 'Employee record not found' });
  }

  const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role || '';
  if (roleSlug !== 'super_admin') {
    const isOwnProfile = String(employee.user?._id || employee.user || '') === String(req.user._id);
    const isManagerOrHrm =
      roleSlug === 'admin' ||
      roleSlug === 'hrm_admin' ||
      roleSlug === 'hrm_manager' ||
      roleSlug === 'hrm_employee';

    if (!isOwnProfile && !isManagerOrHrm) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this employee profile' });
    }

    const companyId = await getTenantCompanyId(req.user);
    if (companyId) {
      const { userIds } = await getTenantUserAndEmployeeIds(companyId);
      const empComp = employee.company?.toString();
      const empUserInTenant = userIds.some((uid) => uid.toString() === (employee.user?._id || employee.user)?.toString());
      if (!isOwnProfile && empComp !== companyId && !empUserInTenant) {
        return res.status(403).json({ success: false, message: 'Not authorized to view this employee profile' });
      }
    }
  }

  res.json({ success: true, data: employee });
};
