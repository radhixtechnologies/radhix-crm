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

    console.log('EmployeeService.getEmployees - Filters:', filterFields, 'Options:', optionFields);

    // Use query builder to build advanced filters
    let { query, options: queryOptions } = buildQuery.buildEmployeeQuery({ ...filterFields, ...optionFields });

    console.log('EmployeeService.getEmployees - Built query:', JSON.stringify(query, null, 2));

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
    if (filterFields.search && filterFields.search.trim()) {
      const searchTerm = filterFields.search.trim();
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

    if (filterFields.name) {
      const matchingUsers = await User.find({ name: { $regex: filterFields.name, $options: 'i' } }).select('_id').lean();
      const nameClause = { user: { $in: matchingUsers.map((u) => u._id) } };
      query = query && Object.keys(query).length > 0 ? { $and: [query, nameClause] } : nameClause;
    }

    if (filterFields.email) {
      const matchingUsers = await User.find({ email: { $regex: filterFields.email, $options: 'i' } }).select('_id').lean();
      const emailClause = { user: { $in: matchingUsers.map((u) => u._id) } };
      query = query && Object.keys(query).length > 0 ? { $and: [query, emailClause] } : emailClause;
    }

    // Handle skills multi-select
    if (filterFields.skills) {
      const skills = Array.isArray(filterFields.skills) ? filterFields.skills : filterFields.skills.split(',');
      query.skills = { $in: skills.map(s => s.trim()) };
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

    // Handle sorting for nested fields (user.name)
    let sortQuery = queryOptions.sort;
    if (options.sortBy) {
      if (options.sortBy === 'user.name' || options.sortBy === 'name') {
        // For nested field sorting, we need to sort after population
        // MongoDB doesn't support direct sorting on populated fields
        sortQuery = { 'user.name': options.sortOrder === 'asc' ? 1 : -1 };
      } else {
        sortQuery = { [options.sortBy]: options.sortOrder === 'asc' ? 1 : -1 };
      }
    }

    // Populate user and manager by default
    const finalOptions = {
      ...queryOptions,
      populate: options.populate || 'user manager',
      sort: sortQuery,
    };

    query = await applyTenantScope(query, user, 'employee');
    const employees = await employeeRepository.findAll(query, finalOptions);
    const total = await employeeRepository.count(query);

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
      if (!userToUse) {
        // Create new user with auto-generated password
        const { name, email, password, department } = data;

        // Auto-generate password if not provided (for security, admin shouldn't set passwords)
        let userPassword = password;
        if (!userPassword) {
          const crypto = require('crypto');
          userPassword = crypto.randomBytes(8).toString('hex');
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



        userToUse = await User.create({
          name: name || email.split('@')[0],
          email,
          password: userPassword,
          role: roleSlugForUser,
          department: department || null,
          company: creatorCompanyId || null,
        });

        // Store generated password for response (will be removed before returning)
        userToUse._generatedPassword = userPassword;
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

    // Prepare response
    const response = {
      success: true,
      data: populatedEmployee,
      message: 'Employee created successfully',
    };

    // Include generated password in response if user was created with auto-generated password
    if (userToUse._generatedPassword) {
      response.generatedPassword = userToUse._generatedPassword;
      response.message = 'Employee created successfully. A temporary password has been generated.';
    }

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

    // Check access & enforce field restrictions for non-admin self-updates
    const isAdminOrHr = ['super_admin', 'admin', 'hrm_admin'].includes(roleSlug);
    if (!isAdminOrHr) {
      const currentEmployee = await employeeRepository.findByUserId(user._id);
      if (!currentEmployee || currentEmployee._id.toString() !== id) {
        throw new AppError('Not authorized to update this employee', 403);
      }
      // Strip privileged fields so employees cannot escalate roles or alter salary/company
      const sanitized = { ...data };
      delete sanitized.role;
      delete sanitized.department;
      delete sanitized.designation;
      delete sanitized.salary;
      delete sanitized.salaryStructure;
      delete sanitized.salaryChangeReason;
      delete sanitized.company;
      delete sanitized.status;
      delete sanitized.employeeId;
      delete sanitized.manager;
      delete sanitized.joiningDate;
      data = sanitized;
    }

    // Check if Admin is trying to update Super Admin employee or cross-tenant employee
    const canAccess = await canAccessEmployeeResource(existingEmployee, user);
    if (!canAccess) {
      throw new AppError('Not authorized to update this employee', 403);
    }

    // Check if employee ID already exists (if being changed)
    if (data.employeeId && data.employeeId !== existingEmployee.employeeId) {
      const exists = await employeeRepository.employeeIdExists(data.employeeId, id);
      if (exists) {
        throw new AppError('Employee ID already exists', 400);
      }
    }

    // Handle salary history if salary is being updated (admin only)
    if (isAdminOrHr && data.salary && data.salary !== existingEmployee.salary) {
      const salaryHistoryEntry = {
        effectiveDate: new Date(),
        salary: data.salary,
        salaryStructure: data.salaryStructure || existingEmployee.salaryStructure,
        changedBy: user._id,
        reason: data.salaryChangeReason || 'Salary update',
      };
      await employeeRepository.addSalaryHistory(id, salaryHistoryEntry);
    }

    // Update employee
    const employee = await employeeRepository.updateById(id, data, {
      populate: 'user manager',
    });

    if (isAdminOrHr && employee.user && (data.role || data.department)) {
      await syncEmployeeUserRole(employee.user._id || employee.user, data.department, data.role);
    }

    return {
      success: true,
      data: employee,
      message: 'Employee updated successfully',
    };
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
