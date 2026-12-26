const mongoose = require('mongoose');
const Company = require('../models/Company');
const User = require('../models/User');

// In-memory cache with TTL for multi-tenant mapping
const tenantIdsCache = new Map();
const tenantCompanyCache = new Map();
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCached(cache, key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(cache, key, data, ttl = CACHE_TTL_MS) {
  cache.set(key, { data, expiresAt: Date.now() + ttl });
}

function invalidateTenantCache(companyId) {
  if (companyId) {
    tenantIdsCache.delete(companyId.toString());
  } else {
    tenantIdsCache.clear();
    tenantCompanyCache.clear();
  }
}

/**
 * Get tenant company ID for a user.
 * Returns null if user is super_admin (meaning no tenant boundary).
 *
 * @param {Object} user - Authenticated user object
 * @returns {Promise<string|null>} Company ID string or null
 */
async function getTenantCompanyId(user) {
  if (!user) return null;
  const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;
  if (roleSlug === 'super_admin') return null;

  if (user.company) {
    return user.company._id ? user.company._id.toString() : user.company.toString();
  }

  const userIdStr = user._id ? user._id.toString() : user.toString();
  const cachedCompanyId = getCached(tenantCompanyCache, userIdStr);
  if (cachedCompanyId !== null) {
    return cachedCompanyId;
  }

  // Check if user is owner of a company
  const owned = await Company.findOne({ owner: user._id }).select('_id');
  if (owned) {
    const compId = owned._id.toString();
    setCached(tenantCompanyCache, userIdStr, compId);
    if (typeof User?.findByIdAndUpdate === 'function') {
      await User.findByIdAndUpdate(user._id, { company: owned._id }).catch(() => {});
    }
    return compId;
  }

  // Fallback to Employee.company when User.company wasn't synced yet
  const Employee = require('../models/Employee');
  if (typeof Employee?.findOne === 'function') {
    const emp = await Employee.findOne({ user: user._id, deletedAt: null }).select('company').lean?.()
      || await Employee.findOne({ user: user._id, deletedAt: null }).select('company');
    if (emp?.company) {
      const empCompId = emp.company._id ? emp.company._id.toString() : emp.company.toString();
      setCached(tenantCompanyCache, userIdStr, empCompId);
      if (typeof User?.findByIdAndUpdate === 'function') {
        await User.findByIdAndUpdate(user._id, { company: emp.company }).catch(() => {});
      }
      return empCompId;
    }
  }

  setCached(tenantCompanyCache, userIdStr, null, 10000);
  return null;
}

/**
 * Retrieves all User IDs and Employee IDs belonging to a tenant company.
 *
 * @param {string|mongoose.Types.ObjectId} companyId
 * @returns {Promise<{ userIds: mongoose.Types.ObjectId[], employeeIds: mongoose.Types.ObjectId[] }>}
 */
async function getTenantUserAndEmployeeIds(companyId) {
  if (!companyId) return { userIds: [], employeeIds: [] };

  const compIdStr = companyId.toString();
  const cached = getCached(tenantIdsCache, compIdStr);
  if (cached) {
    return cached;
  }

  const compObjId = mongoose.isValidObjectId(companyId) ? new mongoose.Types.ObjectId(companyId) : companyId;
  const users = await User.find({ company: compObjId }).select('_id').lean();
  const userIds = users.map((u) => u._id);

  // Lazy require Employee to prevent circular reference
  const Employee = require('../models/Employee');
  const employees = await Employee.find({
    $or: [
      { company: compObjId },
      { user: { $in: userIds } },
    ],
  }).select('_id user').lean();

  const employeeIds = employees.map((e) => e._id?._id || e._id).filter((id) => mongoose.isValidObjectId(id));
  const employeeUserIds = employees.map((e) => e.user?._id || e.user).filter((id) => mongoose.isValidObjectId(id));

  const combinedUserIds = Array.from(new Set([
    ...userIds.filter((id) => mongoose.isValidObjectId(id)).map((id) => id.toString()),
    ...employeeUserIds.map((id) => id.toString()),
  ])).map((id) => new mongoose.Types.ObjectId(id));

  const result = { userIds: combinedUserIds, employeeIds };
  setCached(tenantIdsCache, compIdStr, result);
  return result;
}

/**
 * Enforces multi-tenant data isolation on MongoDB query objects.
 * Guarantees that tenants NEVER see data from other tenants or from super_admin demo data.
 *
 * @param {Object} query - Existing MongoDB query object
 * @param {Object} user - Authenticated user
 * @param {string} modelType - Entity type ('employee', 'realEstateProperty', 'lead', etc.)
 * @returns {Promise<Object>} Safe, tenant-isolated query
 */
async function applyTenantScope(query = {}, user, modelType = 'default') {
  if (!user) return query;
  const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;
  if (roleSlug === 'super_admin') return query;

  const companyId = await getTenantCompanyId(user);
  if (!companyId) {
    // Isolated user without company: restrict to own records only
    if (modelType === 'employee') {
      const Employee = require('../models/Employee');
      const selfEmp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
      const ownId = selfEmp?._id || new mongoose.Types.ObjectId();
      return query && Object.keys(query).length > 0
        ? { $and: [query, { _id: ownId }] }
        : { _id: ownId };
    }
    if (modelType === 'attendance' || modelType === 'leave') {
      const Employee = require('../models/Employee');
      const selfEmp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
      const ownEmpId = selfEmp?._id || new mongoose.Types.ObjectId();
      return query && Object.keys(query).length > 0
        ? { $and: [query, { employee: ownEmpId }] }
        : { employee: ownEmpId };
    }
    if (modelType === 'task') {
      const Employee = require('../models/Employee');
      const selfEmp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
      const cond = {
        $or: [
          { createdBy: user._id },
          ...(selfEmp ? [{ assignedTo: selfEmp._id }] : []),
        ],
      };
      return query && Object.keys(query).length > 0
        ? { $and: [query, cond] }
        : cond;
    }
    if (modelType === 'goal') {
      const Employee = require('../models/Employee');
      const selfEmp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
      const cond = {
        $or: [
          { assignedBy: user._id },
          ...(selfEmp ? [{ assignedTo: selfEmp._id }, { employee: selfEmp._id }] : []),
        ],
      };
      return query && Object.keys(query).length > 0
        ? { $and: [query, cond] }
        : cond;
    }
    if (modelType === 'announcement') {
      const cond = { author: user._id };
      return query && Object.keys(query).length > 0
        ? { $and: [query, cond] }
        : cond;
    }
    if (modelType === 'lead' || modelType === 'followup' || modelType === 'client' || modelType === 'contact') {
      const Employee = require('../models/Employee');
      const selfEmp = await Employee.findOne({ user: user._id, deletedAt: null }).select('_id');
      const assigneeIds = selfEmp ? [selfEmp._id, user._id] : [user._id];
      const ownCondition = {
        $or: [
          { createdBy: user._id },
          { assignedTo: { $in: assigneeIds } },
        ],
      };
      return query && Object.keys(query).length > 0
        ? { $and: [query, ownCondition] }
        : ownCondition;
    }
    return query && Object.keys(query).length > 0
      ? { $and: [query, { createdBy: user._id }] }
      : { createdBy: user._id };
  }

  const { userIds, employeeIds } = await getTenantUserAndEmployeeIds(companyId);
  const compObjId = new mongoose.Types.ObjectId(companyId);

  let tenantCondition;
  if (modelType === 'employee') {
    tenantCondition = {
      $or: [
        { company: compObjId },
        { user: { $in: userIds } },
      ],
    };
  } else if (modelType === 'attendance' || modelType === 'leave') {
    tenantCondition = {
      employee: { $in: employeeIds.length > 0 ? employeeIds : [new mongoose.Types.ObjectId()] },
    };
  } else if (modelType === 'task') {
    tenantCondition = {
      $or: [
        { createdBy: { $in: userIds } },
        { assignedBy: { $in: userIds } },
        ...(employeeIds.length ? [{ assignedTo: { $in: employeeIds } }] : []),
      ],
    };
  } else if (modelType === 'goal') {
    tenantCondition = {
      $or: [
        { company: compObjId },
        { assignedBy: { $in: userIds } },
        ...(employeeIds.length ? [{ assignedTo: { $in: employeeIds } }, { employee: { $in: employeeIds } }] : []),
      ],
    };
  } else if (modelType === 'announcement') {
    tenantCondition = {
      $or: [
        { company: compObjId },
        { author: { $in: userIds } },
      ],
    };
  } else if (modelType === 'realEstateProperty') {
    tenantCondition = {
      $or: [
        { company: compObjId },
        { createdBy: { $in: userIds } },
      ],
    };
  } else if (modelType === 'realEstateSiteVisit' || modelType === 'realEstateBooking' || modelType === 'realEstateOffer') {
    tenantCondition = {
      $or: [
        { company: compObjId },
        { createdBy: { $in: userIds } },
        ...(employeeIds.length ? [{ assignedAgent: { $in: employeeIds } }] : []),
      ],
    };
  } else if (modelType === 'lead') {
    tenantCondition = {
      $or: [
        { tenantCompany: compObjId },
        { createdBy: { $in: userIds } },
        ...(employeeIds.length || userIds.length ? [{ assignedTo: { $in: [...employeeIds, ...userIds] } }] : []),
      ],
    };
  } else if (modelType === 'deal') {
    tenantCondition = {
      $or: [
        { tenantCompany: compObjId },
        { createdBy: { $in: userIds } },
        ...(userIds.length ? [{ assignedTo: { $in: userIds } }] : []),
      ],
    };
  } else if (modelType === 'followup') {
    const isMgr = isTeamManagerOrAdmin(user);
    const { assigneeIds } = isMgr ? { assigneeIds: [] } : await resolveOwnAssigneeIds(user);
    const assigneeScope = isMgr ? [...employeeIds, ...userIds] : assigneeIds;
    tenantCondition = {
      $or: [
        { company: compObjId },
        { createdBy: { $in: userIds } },
        ...(assigneeScope.length ? [{ assignedTo: { $in: assigneeScope } }] : []),
      ],
    };
  } else if (modelType === 'client' || modelType === 'contact') {
    const isMgr = isTeamManagerOrAdmin(user);
    const { assigneeIds } = isMgr ? { assigneeIds: [] } : await resolveOwnAssigneeIds(user);
    const assigneeScope = isMgr ? [...employeeIds, ...userIds] : assigneeIds;
    tenantCondition = {
      $or: [
        { tenantCompany: compObjId },
        { createdBy: { $in: userIds } },
        ...(assigneeScope.length ? [{ assignedTo: { $in: assigneeScope } }] : []),
      ],
    };
  } else if (
    modelType === 'vendor' ||
    modelType === 'quotation' ||
    modelType === 'proposal' ||
    modelType === 'contract' ||
    modelType === 'partner' ||
    modelType === 'freelancer'
  ) {
    tenantCondition = {
      $or: [
        { tenantCompany: compObjId },
        { createdBy: { $in: userIds } },
      ],
    };
  } else {
    // Default condition for all other industry & system models
    tenantCondition = {
      $or: [
        { company: compObjId },
        { createdBy: { $in: userIds } },
      ],
    };
  }

  if (!query || Object.keys(query).length === 0) {
    return tenantCondition;
  }

  // If query already contains $and, append tenantCondition
  if (query.$and && Array.isArray(query.$and)) {
    return {
      ...query,
      $and: [...query.$and, tenantCondition],
    };
  }

  return { $and: [query, tenantCondition] };
}

const TEAM_MANAGER_EXACT_ROLES = new Set(['super_admin', 'admin', 'manager']);

function getRoleSlug(user) {
  if (!user) return '';
  if (typeof user.role === 'string') return user.role.toLowerCase().trim();
  return String(user.role?.slug || user.role?.name || '').toLowerCase().trim();
}

function isSuperAdminUser(user) {
  return getRoleSlug(user) === 'super_admin';
}

/**
 * True for company/team admins and managers who can view team-wide records
 * within their tenant. Individual salespersons and employees return false.
 */
function isTeamManagerOrAdmin(user) {
  const slug = getRoleSlug(user);
  if (!slug) return false;
  if (TEAM_MANAGER_EXACT_ROLES.has(slug)) return true;
  return slug.endsWith('_admin') || slug.endsWith('_manager');
}

/**
 * Safely combine two Mongo filter objects using $and so neither's $or/$and keys overwrite the other.
 */
function intersectQuery(baseQuery = {}, extraCondition = {}) {
  const hasBase = baseQuery && Object.keys(baseQuery).length > 0;
  const hasExtra = extraCondition && Object.keys(extraCondition).length > 0;
  if (!hasBase && !hasExtra) return {};
  if (!hasBase) return extraCondition;
  if (!hasExtra) return baseQuery;
  if (Array.isArray(baseQuery.$and)) {
    return {
      ...baseQuery,
      $and: [...baseQuery.$and, extraCondition],
    };
  }
  return { $and: [baseQuery, extraCondition] };
}

/**
 * Resolve the current user's own Employee._id, User._id, and combined assigneeIds array
 * (handling legacy data where assignedTo may store either Employee._id or User._id).
 */
async function resolveOwnAssigneeIds(user) {
  const ownUserId = user?._id || user?.id || null;
  let ownEmpId = user?.employeeId?._id || user?.employeeId || null;

  if (!ownEmpId && ownUserId) {
    const Employee = require('../models/Employee');
    const emp = await Employee.findOne({ user: ownUserId, deletedAt: null }).select('_id').lean();
    if (emp?._id) ownEmpId = emp._id;
  }

  const seen = new Set();
  const assigneeIds = [];
  for (const candidate of [ownEmpId, ownUserId]) {
    if (candidate) {
      const key = String(candidate);
      if (!seen.has(key)) {
        seen.add(key);
        assigneeIds.push(candidate);
      }
    }
  }

  return { ownUserId, ownEmpId, assigneeIds };
}

const DEFAULT_PLAN_MODULES_BY_SLUG = {
  starter: ['dashboard', 'employee', 'sales', 'hrm', 'finance'],
  pro: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics'],
  enterprise: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics', 'settings'],
};

/**
 * Resolve a SubscriptionPlan object for a company when subscription.plan was not populated
 * or had empty modules in legacy database documents.
 *
 * @param {Object} company
 * @returns {Promise<Object|null>}
 */
async function resolveCompanyPlan(company) {
  const existingPlan = company?.subscription?.plan;
  if (existingPlan && Array.isArray(existingPlan.allowedModules) && existingPlan.allowedModules.length > 0) {
    return existingPlan;
  }

  const slug = String(company?.subscription?.planSlug || existingPlan?.slug || '').toLowerCase().trim();
  const SubscriptionPlan = require('../models/SubscriptionPlan');

  if (existingPlan && mongoose.isValidObjectId(existingPlan?._id || existingPlan)) {
    const byId = await SubscriptionPlan.findById(existingPlan._id || existingPlan).lean().catch(() => null);
    if (byId && Array.isArray(byId.allowedModules) && byId.allowedModules.length > 0) {
      return byId;
    }
  }

  if (slug) {
    const bySlug = await SubscriptionPlan.findOne({ slug }).lean().catch(() => null);
    if (bySlug && Array.isArray(bySlug.allowedModules) && bySlug.allowedModules.length > 0) {
      return bySlug;
    }
    if (DEFAULT_PLAN_MODULES_BY_SLUG[slug]) {
      return { slug, allowedModules: DEFAULT_PLAN_MODULES_BY_SLUG[slug] };
    }
  }

  if (company?._id || existingPlan?._id) {
    return { slug: slug || 'starter', allowedModules: DEFAULT_PLAN_MODULES_BY_SLUG.starter };
  }

  return existingPlan || null;
}

/**
 * Hydrate user.company (owner or employee record fallback) with populated subscription.plan.
 *
 * @param {Object} user
 * @returns {Promise<Object|null>}
 */
async function hydrateUserCompanyPlan(user) {
  if (!user || typeof user !== 'object') return null;

  if (!user.company) {
    let company = await Company.findOne({ owner: user._id }).populate('subscription.plan');
    if (!company) {
      const Employee = require('../models/Employee');
      const emp = await Employee.findOne({ user: user._id, deletedAt: null }).select('company').lean();
      if (emp?.company) {
        company = await Company.findById(emp.company).populate('subscription.plan');
      }
    }
    if (company) {
      user.company = company;
      await User.findByIdAndUpdate(user._id, { company: company._id });
    }
  } else if (typeof user.company.populate === 'function' && user.company.subscription?.plan && !Array.isArray(user.company.subscription.plan.allowedModules)) {
    await user.company.populate('subscription.plan');
  }

  return user.company || null;
}

async function resolveCreatorCompanyId(user) {
  if (!user) return null;
  const tenantCompanyId = await getTenantCompanyId(user);
  if (tenantCompanyId) return tenantCompanyId;

  if (user.company) {
    return user.company._id ? user.company._id.toString() : user.company.toString();
  }

  if (user._id) {
    const owned = await Company.findOne({ owner: user._id }).select('_id').lean?.()
      || await Company.findOne({ owner: user._id }).select('_id');
    if (owned?._id) {
      return owned._id.toString();
    }
  }

  return null;
}

module.exports = {
  getTenantCompanyId,
  resolveCreatorCompanyId,
  getTenantUserAndEmployeeIds,
  applyTenantScope,
  invalidateTenantCache,
  getRoleSlug,
  isSuperAdminUser,
  isTeamManagerOrAdmin,
  intersectQuery,
  resolveOwnAssigneeIds,
  resolveCompanyPlan,
  hydrateUserCompanyPlan,
};
