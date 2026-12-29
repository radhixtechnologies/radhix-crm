const employeeRepository = require('../repositories/employeeRepository');
const leaveBalanceRepository = require('../repositories/leaveBalanceRepository');
const User = require('../models/User');
const LeaveBalance = require('../models/LeaveBalance');
const { generateEmployeeId } = require('../utils/employeeHelper');
const AppError = require('../utils/AppError');
const buildQuery = require('../utils/buildQuery');
const { addSuperAdminFilter, canAccessEmployeeResource, filterSuperAdminEmployees } = require('../utils/roleFilter');
const permissionService = require('./permissionService');
const syncEmployeeUserRole = require('../utils/syncEmployeeUserRole');
const { applyTenantScope, getTenantCompanyId, resolveCreatorCompanyId, getTenantUserAndEmployeeIds, invalidateTenantCache } = require('../utils/tenantHelper');

/**
 * Employee Service
 * Handles business logic for employee operations
 */
class EmployeeService {
  /**
   * Get all employees
   * @param {Object} filters - Query filters
   * @param {Object} options - Query options
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async getEmployees(filters = {}, options = {}, user) {
    // Separate filter fields from option fields
    const filterFields = { ...filters };
    const optionFields = { ...options };

    // Remove option fields from filterFields if they exist
    ['page', 'limit', 'skip', 'sortBy', 'sortOrder', 'sort', 'populate'].forEach(key => {
      if (filterFields[key]) {
        optionFields[key] = filterFields[key];
        delete filterFields[key];
      }
    });

    const base = { ...filterFields, ...optionFields };
    for (const field of ['name','email','role','search','skills']) delete base[field];
    const literal = value => String(value || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let { query, options: queryOptions } = buildQuery.buildEmployeeQuery(base);
    queryOptions.page = Math.max(1, queryOptions.page);
    queryOptions.limit = Math.max(1, queryOptions.limit);
    queryOptions.skip = (queryOptions.page - 1) * queryOptions.limit;

    // Use permission service to determine scope dynamic
    const scope = await permissionService.getPermissionScope(user, 'employee', 'read');
    const isAdmin = await permissionService.isAdmin(user);

    if (scope === 'own') {
      const employee = await employeeRepository.findByUserId(user._id);
      if (!employee) {
        throw new AppError('Employee record not found', 404, 'EMPLOYEE_NOT_FOUND');
      }
      query._id = employee._id;
    } else if (scope === 'department' && user.department) {
      query.department = user.department;
    }

    // Multi-tenant data isolation
    query = await applyTenantScope(query, user, 'employee');

    // Filter out Super Admin employees for Admin users
    if (isAdmin) {
      query = await addSuperAdminFilter(query, user);
    }

    // Search user.name and user.email cleanly without breaking tenant $and/$or isolation
    const User = require('../models/User');
    if (literal(filterFields.search)) {
      const searchTerm = literal(filterFields.search);
      const searchRegex = { $regex: searchTerm, $options: 'i' };
      const matchingUsers = await User.find({
        $or: [{ name: searchRegex }, { email: searchRegex }],
      }).select('_id').lean();
      const matchingUserIds = matchingUsers.map((u) => u._id);

      const searchClause = {
        $or: [
          { employeeId: searchRegex },
          { designation: searchRegex },
          ...(matchingUserIds.length ? [{ user: { $in: matchingUserIds } }] : []),
        ],
      };
      query = query && Object.keys(query).length > 0 ? { $and: [query, searchClause] } : searchClause;
    }

    const { name, email, role, skills } = filterFields;
    if (name || email || role) {
      const fields = {};
      if (name) fields.name = new RegExp(literal(name), 'i');
      if (email) fields.email = new RegExp(literal(email), 'i');
      if (role) fields.role = String(role);
      const users = await User.distinct('_id', fields);
      query = { $and: [query, { user: { $in: users } }] };
    }
    if (skills) {
      query['skills.name'] = { $in: String(skills).split(',').map(item => item.trim()).filter(Boolean) };
    }

    // Experience range
    if (filterFields.experienceMin) {
      query.experience = query.experience || {};
      query.experience.$gte = parseFloat(filterFields.experienceMin);
    }
    if (filterFields.experienceMax) {
      query.experience = query.experience || {};
      query.experience.$lte = parseFloat(filterFields.experienceMax);
    }

    // Salary range
    if (filterFields.salaryMin) {
      query.salary = query.salary || {};
      query.salary.$gte = parseFloat(filterFields.salaryMin);
    }
    if (filterFields.salaryMax) {
      query.salary = query.salary || {};
      query.salary.$lte = parseFloat(filterFields.salaryMax);
    }

    // Joining date range
    if (filterFields.joiningDateStart) {
      query.joiningDate = query.joiningDate || {};
      query.joiningDate.$gte = new Date(filterFields.joiningDateStart);
    }
    if (filterFields.joiningDateEnd) {
      const endDate = new Date(filterFields.joiningDateEnd);
      endDate.setHours(23, 59, 59, 999);
      query.joiningDate = query.joiningDate || {};
      query.joiningDate.$lte = endDate;
    }

    // Work location
    if (filterFields.workLocation) {
      query.workLocation = { $regex: filterFields.workLocation, $options: 'i' };
    }

    // Manager filter
    if (filterFields.managerId) {
      query.manager = filterFields.managerId;
    }

    const sort = { ...queryOptions.sort, _id: 1 };
    if (sort.name) {
      sort['user.name'] = sort.name;
      delete sort.name;
    }
    const [employees, total] = await Promise.all([
      employeeRepository.findAll(query, { ...queryOptions, populate: options.populate || 'user manager', sort }),
      employeeRepository.count({ ...query }),
    ]);

    return {
      success: true,
      data: employees,
      meta: {
        page: queryOptions.page,
        limit: queryOptions.limit,
        total,
        pages: Math.ceil(total / queryOptions.limit),
      },
    };
  }

  /**
   * Get employee by ID
   * @param {String} id - Employee ID
   * @param {Object} options - Query options
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async getEmployeeById(id, options = {}, user) {
    let employee = null;

    if (id === 'me' || id === user?._id?.toString()) {
      employee = await employeeRepository.findByUserId(user._id);
    } else {
      employee = await employeeRepository.findById(id, options);
    }

    // Fallback: if not found by Employee ID, try finding by User ID
    // This handles cases where the frontend passes User ID instead of Employee ID
    if (!employee) {
      const mongoose = require('mongoose');
      // Check if the ID is a valid ObjectId before looking up
      if (mongoose.Types.ObjectId.isValid(id)) {
        employee = await employeeRepository.findByUserId(id);
      }
    }

    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    // Check access - use permission service for more robust check
    const scope = await permissionService.getPermissionScope(user, 'employee', 'read');
    const isAdmin = await permissionService.isAdmin(user);

    if (scope === 'own') {
      const currentEmployee = await employeeRepository.findByUserId(user._id);
      if (!currentEmployee || currentEmployee._id.toString() !== employee._id.toString()) {
        throw new AppError('Not authorized to view this employee', 403);
      }
    } else if (scope === 'department') {
      if (user.department && employee.department !== user.department) {
        throw new AppError('Not authorized to view employees outside your department', 403);
      }
    }

    // Check if Admin is trying to access Super Admin employee
    if (isAdmin) {
      const canAccess = await canAccessEmployeeResource(employee, user);
      if (!canAccess) {
        throw new AppError('Not authorized to access this employee', 403);
      }
    }
    const roleSlug = typeof user?.role === 'object' ? user.role?.slug : user?.role;
    if (roleSlug !== 'super_admin') {
      const companyId = await getTenantCompanyId(user);
      if (companyId) {
        const { userIds } = await getTenantUserAndEmployeeIds(companyId);
        const isOwnEmp = (employee.user?._id || employee.user)?.toString() === user?._id?.toString();
        const empComp = employee.company?.toString();
        const empUserInTenant = userIds.some((uid) => uid.toString() === (employee.user?._id || employee.user)?.toString());
        if (!isOwnEmp && empComp !== companyId && !empUserInTenant) {
          throw new AppError('Employee not found or access denied', 404);
        }
      }
    }

    return {
      success: true,
      data: employee,
    };
  }

  /**
   * Create employee
   * @param {Object} data - Employee data
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async createEmployee(data, user) {
    const creatorCompanyId = await resolveCreatorCompanyId(user);

    // Enforce tenant company subscription quota for team members
    if (creatorCompanyId) {
      const Company = require('../models/Company');
      const SubscriptionPlan = require('../models/SubscriptionPlan');
      const company = await Company.findById(creatorCompanyId).populate('subscription.plan');
      if (company) {
        const plan = company.subscription?.plan || await SubscriptionPlan.findOne({ slug: company.subscription?.planSlug || 'starter' });
        const maxEmployees = plan?.limits?.maxEmployees ?? (company.subscription?.planSlug === 'starter' ? 5 : 25);
        const currentCount = await employeeRepository.count({ company: creatorCompanyId, status: { $ne: 'terminated' } });
        if (currentCount >= maxEmployees) {
          throw new AppError(
            `Subscription Plan Limit Reached: Your current plan (${plan?.name || 'Starter Plan'}) allows up to ${maxEmployees} active team members. Please upgrade your subscription to add more members.`,
            403,
            'QUOTA_EXCEEDED'
          );
        }
      }
    }
    // Generate employee ID if not provided
    if (!data.employeeId) {
      data.employeeId = await generateEmployeeId(data.idDeptCode);
    }

    // Check if employee ID already exists
    const exists = await employeeRepository.employeeIdExists(data.employeeId);
    if (exists) {
      throw new AppError('Employee ID already exists', 400);
    }

    // Handle user creation/linking
    let userToUse = null;
    if (data.userId) {
      userToUse = await User.findById(data.userId);
      if (!userToUse) {
        throw new AppError('User not found', 404);
      }
      // Check if employee already exists for this user
      const existingEmployee = await employeeRepository.findByUserId(data.userId);
      if (existingEmployee) {
        throw new AppError('Employee already exists for this user', 400);
      }
    } else if (data.email) {
      // Create new user if email provided
      userToUse = await User.findOne({ email: data.email });
    const { getPhoneValidationError, validateNonNegativeNumber } = require('../utils/validators');
    if (data.phone) {
      const phoneErr = getPhoneValidationError(data.phone, { label: 'Phone number' });
      if (phoneErr) throw new AppError(phoneErr, 400);
    }
    if (data.alternatePhone) {
      const altErr = getPhoneValidationError(data.alternatePhone, { label: 'Alternate phone' });
      if (altErr) throw new AppError(altErr, 400);
    }
    if (data.salary !== undefined && data.salary !== '') {
      const salErr = validateNonNegativeNumber(data.salary, 'Salary', { allowZero: true });
      if (salErr) throw new AppError(salErr, 400);
    }

    if (!userToUse) {
        // Create new user with auto-generated password
        const { name, email, password, department } = data;
        const autoGenerated = !password;

        // Auto-generate secure random password if not provided (never exposed in plaintext)
        let userPassword = password;
        if (!userPassword) {
          const crypto = require('crypto');
          userPassword = crypto.randomBytes(16).toString('hex');
        }

        // Determine role
        const Role = require('../models/Role');
        let roleSlugForUser;

        // 1. Check if role is explicitly provided (e.g. by Admin)
        if (data.role && data.role.trim() !== '') {
          const explicitRole = await Role.findById(data.role);
          if (explicitRole) {
            roleSlugForUser = explicitRole.slug;
          }
        }

        // 2. If no role provided or found, fallback to department mapping
        if (!roleSlugForUser) {
          let roleSlug = 'employee'; // Default

          if (department === 'Sales') {
            roleSlug = 'sales_employee';
          } else if (department === 'HR' || department === 'HRM') {
            roleSlug = 'hrm_employee';
          } else if (department === 'Finance') {
            roleSlug = 'finance_employee';
          } else if (department === 'Operations') {
            roleSlug = 'operations_employee';
          } else if (department === 'Management') {
            roleSlug = 'management_employee';
          }

          let employeeRole = await Role.findOne({ slug: roleSlug });
          if (!employeeRole && roleSlug === 'employee') {
            employeeRole = await Role.create({
              name: 'Employee',
              slug: 'employee',
              level: 1,
              modules: ['dashboard', 'employee'],
              permissions: [],
            });
          }
          if (!employeeRole) {
            throw new AppError(`Role ${roleSlug} not found. Please run seed script.`, 500);
          }
          roleSlugForUser = employeeRole.slug;
        }



        const crypto = require('crypto');
        let rawInviteToken = '';
        let resetTokenHash;
        let resetExpire;
        if (autoGenerated) {
          rawInviteToken = crypto.randomBytes(24).toString('hex');
          resetTokenHash = crypto.createHash('sha256').update(rawInviteToken).digest('hex');
          resetExpire = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        }

        userToUse = await User.create({
          name: name || email.split('@')[0],
          email,
          password: userPassword,
          role: roleSlugForUser,
          department: department || null,
          company: creatorCompanyId || null,
          mustChangePassword: autoGenerated,
          ...(autoGenerated ? { resetPasswordToken: resetTokenHash, resetPasswordExpire: resetExpire } : {}),
        });

        userToUse._inviteToken = rawInviteToken;
        userToUse._inviteEmail = email;
        userToUse._inviteName = name || email.split('@')[0];
      } else {
        // Check if employee already exists
        const existingEmployee = await employeeRepository.findByUserId(userToUse._id);
        if (existingEmployee) {
          throw new AppError('Employee already exists for this email', 400);
        }
        if (creatorCompanyId && !userToUse.company) {
          userToUse.company = creatorCompanyId;
          await userToUse.save();
        }
      }
    } else {
      throw new AppError('Either userId or email is required', 400);
    }

    // Create employee
    const employeeData = {
      ...data,
      user: userToUse._id,
      company: creatorCompanyId || null,
    };
    delete employeeData.userId;
    delete employeeData.name;
    delete employeeData.email;
    delete data.password;

    const employee = await employeeRepository.create(employeeData);
    if (creatorCompanyId) invalidateTenantCache(creatorCompanyId);

    // Create leave balance for new employee with default values
    const currentYear = new Date().getFullYear();
    await LeaveBalance.create({
      employee: employee._id,
      year: currentYear,
      balances: {
        casual: { total: 12, used: 0, available: 12, pending: 0 },
        sick: { total: 10, used: 0, available: 10, pending: 0 },
        annual: { total: 15, used: 0, available: 15, pending: 0 },
        maternity: { total: 0, used: 0, available: 0, pending: 0 },
        paternity: { total: 0, used: 0, available: 0, pending: 0 },
        unpaid: { total: 0, used: 0, available: 0, pending: 0 },
      },
    });

    await syncEmployeeUserRole(userToUse._id, data.department, data.role);

    // Populate and return
    const populatedEmployee = await employeeRepository.findById(employee._id, {
      populate: 'user manager',
    });

    // Send secure set-password email link instead of returning any plaintext password
    let inviteSent = false;
    if (userToUse._inviteToken) {
      try {
        const { sendEmail } = require('../utils/emailService');
        const publicBase = String(process.env.FRONTEND_URL || 'https://crm.radhix.com').split(',')[0].trim().replace(/\/$/, '');
        const resetUrl = `${publicBase}/reset-password/${userToUse._inviteToken}`;
        await sendEmail({
          to: userToUse._inviteEmail,
          subject: 'Set up your Radhix CRM account password',
          html: `<p>Hi ${userToUse._inviteName},</p><p>Your employee account has been created. Please set your password using the secure link below (valid for 7 days):</p><p><a href="${resetUrl}">${resetUrl}</a></p>`,
        });
        inviteSent = true;
      } catch (mailErr) {
        console.warn('[EmployeeService] Secure invite email could not be sent:', mailErr.message);
      }
    }

    // Prepare response (never expose plaintext passwords in API responses)
    const response = {
      success: true,
      data: populatedEmployee,
      inviteSent,
      mustChangePassword: Boolean(userToUse._inviteToken),
      message: inviteSent
        ? 'Employee created successfully! A secure set-password link has been emailed.'
        : 'Employee created successfully! Send an invite link from Team Invite so they can set their password securely.',
    };

    return response;
  }

  /**
   * Update employee
   * @param {String} id - Employee ID
   * @param {Object} data - Update data
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async updateEmployee(id, data, user) {
    // Check if employee exists
    const existingEmployee = await employeeRepository.findById(id);
    if (!existingEmployee) {
      throw new AppError('Employee not found', 404);
    }

    // Get role slug
    const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;

    const canManage = ['super_admin', 'admin', 'hrm_admin'].includes(roleSlug);
    const account = existingEmployee.user;
    if (!account) throw new AppError('Employee user account not found', 404);
    const own = String(account._id) === String(user._id);
    if ((!canManage && !own) || !await canAccessEmployeeResource(existingEmployee, user)) {
      throw new AppError('Not authorized to update this employee', 403);
    }
    const linked = await User.findById(account._id);
    if (!linked) throw new AppError('Employee user account not found', 404);
    if (!own && roleSlug !== 'super_admin') {
      const company = await getTenantCompanyId(user);
      const target = linked.company || existingEmployee.company;
      if (!company || String(target) !== String(company) || linked.role === 'super_admin') {
        throw new AppError('Not authorized to update this employee', 403);
      }
    }
    return require('./employeeProfileUpdate')(existingEmployee, linked, data, user, roleSlug, canManage);
  }

  /**
   * Delete employee (permanent deletion)
   * Also deletes the associated User account and all related records
   * @param {String} id - Employee ID or User ID
   * @param {Object} currentUser - Current user performing the deletion
   * @returns {Promise<Object>}
   */
  async deleteEmployee(id, currentUser) {
    const requireIfExists = (modulePath) => {
      try {
        return require(modulePath);
      } catch (error) {
        if (error.code === 'MODULE_NOT_FOUND') {
          return null;
        }
        throw error;
      }
    };

    let employee = await employeeRepository.findById(id, { includeDeleted: true });

    // Fallback: if not found by Employee ID, try finding by User ID
    if (!employee) {
      const mongoose = require('mongoose');
      if (mongoose.Types.ObjectId.isValid(id)) {
        const Employee = require('../models/Employee');
        employee = await Employee.findOne({ user: id }).populate('user');
      }
    }

    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    // Check if Admin is trying to delete Super Admin employee
    const canAccess = await canAccessEmployeeResource(employee, currentUser);
    if (!canAccess) {
      throw new AppError('Not authorized to delete this employee', 403);
    }

    const employeeId = employee._id;
    const userId = employee.user?._id || employee.user;

    // 1. Delete associated User account
    if (userId) {
      await User.findByIdAndDelete(userId);
    }

    // 2. Delete Leave Balances
    const LeaveBalance = requireIfExists('../models/LeaveBalance');
    if (LeaveBalance) {
      await LeaveBalance.deleteMany({ employee: employeeId });
    }

    // 3. Delete Attendance records
    const Attendance = requireIfExists('../models/Attendance');
    if (Attendance) {
      await Attendance.deleteMany({ employee: employeeId });
    }

    // 4. Delete Tasks (or unassign them)
    const Task = requireIfExists('../models/Task');
    if (Task) {
      await Task.deleteMany({ assignedTo: employeeId });
      await Task.deleteMany({ creator: employeeId });
    }

    // 5. Delete Leaves
    const Leave = requireIfExists('../models/Leave');
    if (Leave) {
      await Leave.deleteMany({ employee: employeeId });
    }

    // 6. Delete Salary records (Payroll model used in this app; SalarySlip may not exist)
    const SalaryRecordModel = requireIfExists('../models/SalarySlip') || requireIfExists('../models/Payroll');
    if (SalaryRecordModel) {
      await SalaryRecordModel.deleteMany({ employee: employeeId });
    }

    // 7. Delete Performance records
    const Performance = requireIfExists('../models/Performance');
    if (Performance) {
      await Performance.deleteMany({ employee: employeeId });
    }

    // 8. Delete Asset assignments (or mark as unassigned)
    const Asset = requireIfExists('../models/Asset');
    if (Asset) {
      await Asset.updateMany({ assignedTo: employeeId }, { $set: { assignedTo: null, status: 'available' } });
    }

    // 9. Delete Timesheets
    const Timesheet = requireIfExists('../models/Timesheet');
    if (Timesheet) {
      await Timesheet.deleteMany({ employee: employeeId });
    }

    // 10. Delete Reimbursements / expense records if the model exists
    const Reimbursement = requireIfExists('../models/Reimbursement') || requireIfExists('../models/Expense');
    if (Reimbursement) {
      await Reimbursement.deleteMany({ employee: employeeId });
    }

    // Finally, hard delete the employee record
    await employeeRepository.deleteById(employeeId);

    return {
      success: true,
      message: 'Employee, associated user account, and all related records deleted permanently',
    };
  }

  /**
   * Add document to employee
   * @param {String} id - Employee ID
   * @param {Object} document - Document data
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async addDocument(id, document, user) {
    const employee = await employeeRepository.findById(id);
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    const documentData = {
      ...document,
      uploadedBy: user._id,
      uploadedAt: new Date(),
    };

    const updated = await employeeRepository.addDocument(id, documentData);

    return {
      success: true,
      data: updated,
      message: 'Document added successfully',
    };
  }

  /**
   * Remove document from employee
   * @param {String} id - Employee ID
   * @param {String} docId - Document ID
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async removeDocument(id, docId, user) {
    const employee = await employeeRepository.findById(id);
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    // Get role slug
    const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;

    // Check access
    if (roleSlug === 'employee' || roleSlug === 'sales_employee' ||
      roleSlug === 'hrm_employee' || roleSlug === 'finance_employee' ||
      roleSlug === 'operations_employee' || roleSlug === 'management_employee') {
      const currentEmployee = await employeeRepository.findByUserId(user._id);
      if (!currentEmployee || currentEmployee._id.toString() !== id) {
        throw new AppError('Not authorized', 403);
      }
    }

    const updated = await employeeRepository.removeDocument(id, docId);

    return {
      success: true,
      data: updated,
      message: 'Document removed successfully',
    };
  }

  /**
   * Add skill to employee
   * @param {String} id - Employee ID
   * @param {Object} skill - Skill data
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async addSkill(id, skill, user) {
    const employee = await employeeRepository.findById(id);
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    // Get role slug
    const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;

    // Check access - employees can only add skills to their own profile
    if (roleSlug === 'employee' || roleSlug === 'sales_employee' ||
      roleSlug === 'hrm_employee' || roleSlug === 'finance_employee' ||
      roleSlug === 'operations_employee' || roleSlug === 'management_employee') {
      const currentEmployee = await employeeRepository.findByUserId(user._id);
      if (!currentEmployee || currentEmployee._id.toString() !== id) {
        throw new AppError('Not authorized to add skills to this employee', 403);
      }
    }

    const updated = await employeeRepository.addSkill(id, skill);

    return {
      success: true,
      data: updated,
      message: 'Skill added successfully',
    };
  }

  /**
   * Update skill
   * @param {String} id - Employee ID
   * @param {String} skillId - Skill ID
   * @param {Object} skillData - Updated skill data
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async updateSkill(id, skillId, skillData, user) {
    const employee = await employeeRepository.findById(id);
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    const updated = await employeeRepository.updateSkill(id, skillId, skillData);

    return {
      success: true,
      data: updated,
      message: 'Skill updated successfully',
    };
  }

  /**
   * Remove skill
   * @param {String} id - Employee ID
   * @param {String} skillId - Skill ID
   * @param {Object} user - Current user
   * @returns {Promise<Object>}
   */
  async removeSkill(id, skillId, user) {
    const employee = await employeeRepository.findById(id);
    if (!employee) {
      throw new AppError('Employee not found', 404);
    }

    const updated = await employeeRepository.removeSkill(id, skillId);

    return {
      success: true,
      data: updated,
      message: 'Skill removed successfully',
    };
  }
}

module.exports = new EmployeeService();
