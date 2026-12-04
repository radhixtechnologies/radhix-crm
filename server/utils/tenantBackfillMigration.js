const mongoose = require('mongoose');
const Company = require('../models/Company');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Lead = require('../models/Lead');
const Deal = require('../models/Deal');
const Client = require('../models/Client');
const Contact = require('../models/Contact');
const FollowUp = require('../models/FollowUp');
const Activity = require('../models/Activity');
const Proposal = require('../models/Proposal');
const Quotation = require('../models/Quotation');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Project = require('../models/Project');
const Announcement = require('../models/Announcement');
const Goal = require('../models/Goal');

const toIdStr = (val) => (val ? String(val._id || val) : '');

/**
 * Safely backfill missing tenantCompany/company ownership links on existing records
 * without modifying or overwriting any already-scoped multi-tenant records.
 */
async function migrateTenantOwnershipBackfill() {
  const stats = {
    companiesRepaired: 0,
    usersLinked: 0,
    employeesLinked: 0,
    clientsNormalized: 0,
    followUpsBackfilled: 0,
    salesRecordsBackfilled: 0,
    singleOrgRecovered: 0,
  };

  const [companies, plans] = await Promise.all([
    Company.find({}).select('_id owner subscription').sort({ createdAt: 1 }).lean(),
    SubscriptionPlan.find({}).select('_id slug allowedModules').lean(),
  ]);
  const singleCompanyId = companies.length === 1 ? companies[0]._id : null;

  // 0. Repair companies missing a linked SubscriptionPlan or legacy missing subscription dates
  if (companies.length > 0 && plans.length > 0) {
    const planById = new Map(plans.map((p) => [String(p._id), p]));
    const planBySlug = new Map(plans.map((p) => [String(p.slug || '').toLowerCase().trim(), p]));
    const defaultPlan = planBySlug.get('starter') || planBySlug.get('pro') || plans[0];

    const compOps = [];
    for (const comp of companies) {
      const sub = comp.subscription || {};
      const slug = String(sub.planSlug || '').toLowerCase().trim();
      const hasValidPlan = Boolean(sub.plan && planById.get(String(sub.plan)));
      const targetPlan = (hasValidPlan && planById.get(String(sub.plan)))
        || planBySlug.get(slug)
        || defaultPlan;

      const setFields = {};
      if (targetPlan && (!hasValidPlan || !slug)) {
        setFields['subscription.plan'] = targetPlan._id;
        setFields['subscription.planSlug'] = targetPlan.slug;
      }

      const terminalSub = ['canceled', 'expired', 'past_due'].includes(sub.status);
      if (!terminalSub && !sub.trialEndsAt && !sub.currentPeriodEnd) {
        setFields['subscription.status'] = sub.status || 'trial';
        setFields['subscription.trialEndsAt'] = new Date(Date.now() + 14 * 86400000);
        setFields['subscription.currentPeriodEnd'] = new Date(Date.now() + 30 * 86400000);
      }

      if (Object.keys(setFields).length > 0) {
        compOps.push({ updateOne: { filter: { _id: comp._id }, update: { $set: setFields } } });
      }
    }

    if (compOps.length > 0) {
      const res = await Company.bulkWrite(compOps);
      stats.companiesRepaired += res.modifiedCount || 0;
    }
  }

  // 1. Link Company.owner -> User.company when missing
  for (const comp of companies) {
    if (comp.owner) {
      const res = await User.updateOne(
        { _id: comp.owner, $or: [{ company: null }, { company: { $exists: false } }] },
        { $set: { company: comp._id } }
      );
      stats.usersLinked += res.modifiedCount || 0;
    }
  }

  // 2. Load User <-> Employee company maps and sync missing links in both directions
  const [users, employees] = await Promise.all([
    User.find({}).select('_id role company').lean(),
    Employee.find({ deletedAt: null }).select('_id user company').lean(),
  ]);

  const userCompanyMap = new Map();
  const nonSuperAdminUserIds = [];
  for (const u of users) {
    if (u.company) userCompanyMap.set(String(u._id), u.company);
    const slug = typeof u.role === 'string' ? u.role : u.role?.slug || '';
    if (slug !== 'super_admin') nonSuperAdminUserIds.push(u._id);
  }

  const empCompanyMap = new Map();
  const userUpdates = [];
  const empUpdates = [];

  for (const emp of employees) {
    const uId = toIdStr(emp.user);
    const resolvedComp = emp.company || (uId ? userCompanyMap.get(uId) : null) || null;
    if (resolvedComp) {
      empCompanyMap.set(String(emp._id), resolvedComp);
      if (!emp.company) {
        empUpdates.push({
          updateOne: { filter: { _id: emp._id }, update: { $set: { company: resolvedComp } } },
        });
      }
      if (uId && !userCompanyMap.has(uId)) {
        userCompanyMap.set(uId, resolvedComp);
        userUpdates.push({
          updateOne: {
            filter: { _id: emp.user, $or: [{ company: null }, { company: { $exists: false } }] },
            update: { $set: { company: resolvedComp } },
          },
        });
      }
    }
  }

  if (userUpdates.length > 0) {
    const res = await User.bulkWrite(userUpdates);
    stats.usersLinked += res.modifiedCount || 0;
  }
  if (empUpdates.length > 0) {
    const res = await Employee.bulkWrite(empUpdates);
    stats.employeesLinked += res.modifiedCount || 0;
  }

  // 3. Migrate Clients where legacy code wrote Company ObjectId into Client.company instead of tenantCompany
  const objIdClients = await Client.find({
    $or: [{ tenantCompany: null }, { tenantCompany: { $exists: false } }],
    company: { $type: 'objectId' },
  }).select('_id company').lean();

  if (objIdClients.length > 0) {
    const res = await Client.bulkWrite(
      objIdClients.map((c) => ({
        updateOne: { filter: { _id: c._id }, update: { $set: { tenantCompany: c.company } } },
      }))
    );
    stats.clientsNormalized += res.modifiedCount || 0;
  }

  const resolveOwnerCompany = (assignedTo, createdBy, fallbackOwner = null) => {
    const aId = toIdStr(assignedTo);
    const cId = toIdStr(createdBy);
    const fId = toIdStr(fallbackOwner);
    return (
      (aId && (empCompanyMap.get(aId) || userCompanyMap.get(aId))) ||
      (cId && userCompanyMap.get(cId)) ||
      (fId && userCompanyMap.get(fId)) ||
      null
    );
  };

  // 4. Backfill Sales collections (Lead, Deal, Client, Contact, Proposal, Quotation, Activity)
  const backfillMissingTenantField = async (Model, fieldName, selectFields) => {
    const missingDocs = await Model.find({
      $or: [{ [fieldName]: null }, { [fieldName]: { $exists: false } }],
    }).select(selectFields).lean();

    const ops = [];
    for (const doc of missingDocs) {
      const targetComp = resolveOwnerCompany(doc.assignedTo, doc.createdBy, doc.proposalOwner);
      if (targetComp) {
        ops.push({
          updateOne: { filter: { _id: doc._id }, update: { $set: { [fieldName]: targetComp } } },
        });
      }
    }
    if (ops.length > 0) {
      const res = await Model.bulkWrite(ops);
      stats.salesRecordsBackfilled += res.modifiedCount || 0;
    }
  };

  await Promise.all([
    backfillMissingTenantField(Lead, 'tenantCompany', '_id assignedTo createdBy'),
    backfillMissingTenantField(Deal, 'tenantCompany', '_id assignedTo createdBy'),
    backfillMissingTenantField(Client, 'tenantCompany', '_id assignedTo createdBy'),
    backfillMissingTenantField(Contact, 'tenantCompany', '_id assignedTo createdBy'),
    backfillMissingTenantField(Proposal, 'tenantCompany', '_id proposalOwner createdBy'),
    backfillMissingTenantField(Quotation, 'tenantCompany', '_id createdBy'),
    backfillMissingTenantField(Activity, 'company', '_id assignedTo createdBy'),
  ]);

  // 5. Backfill FollowUp.company from linked Lead/Deal/Client or assignee/creator
  const missingFollowUps = await FollowUp.find({
    $or: [{ company: null }, { company: { $exists: false } }],
  }).select('_id type relatedId assignedTo createdBy').lean();

  if (missingFollowUps.length > 0) {
    const leadIds = [];
    const dealIds = [];
    const clientIds = [];
    for (const fu of missingFollowUps) {
      if (!fu.relatedId) continue;
      if (fu.type === 'lead') leadIds.push(fu.relatedId);
      else if (fu.type === 'deal') dealIds.push(fu.relatedId);
      else if (fu.type === 'client') clientIds.push(fu.relatedId);
    }

    const [leads, deals, clients] = await Promise.all([
      leadIds.length ? Lead.find({ _id: { $in: leadIds } }).select('_id tenantCompany').lean() : [],
      dealIds.length ? Deal.find({ _id: { $in: dealIds } }).select('_id tenantCompany').lean() : [],
      clientIds.length ? Client.find({ _id: { $in: clientIds } }).select('_id tenantCompany company').lean() : [],
    ]);

    const entityCompanyMap = new Map();
    for (const l of leads) if (l.tenantCompany) entityCompanyMap.set(String(l._id), l.tenantCompany);
    for (const d of deals) if (d.tenantCompany) entityCompanyMap.set(String(d._id), d.tenantCompany);
    for (const c of clients) {
      const comp = c.tenantCompany || (mongoose.isValidObjectId(c.company) ? c.company : null);
      if (comp) entityCompanyMap.set(String(c._id), comp);
    }

    const fuOps = [];
    for (const fu of missingFollowUps) {
      const relatedComp = fu.relatedId ? entityCompanyMap.get(String(fu.relatedId)) : null;
      const targetComp = relatedComp || resolveOwnerCompany(fu.assignedTo, fu.createdBy);
      if (targetComp) {
        fuOps.push({
          updateOne: { filter: { _id: fu._id }, update: { $set: { company: targetComp } } },
        });
      }
    }
    if (fuOps.length > 0) {
      const res = await FollowUp.bulkWrite(fuOps);
      stats.followUpsBackfilled += res.modifiedCount || 0;
    }
  }

  // 6. Single-workspace recovery: attach remaining legacy/unscoped records ONLY when there is 1 Company in DB
  if (singleCompanyId) {
    const nullCompanyFilter = { $or: [{ company: null }, { company: { $exists: false } }] };
    const nullTenantFilter = { $or: [{ tenantCompany: null }, { tenantCompany: { $exists: false } }] };

    const singleResults = await Promise.all([
      User.updateMany(
        { _id: { $in: nonSuperAdminUserIds }, ...nullCompanyFilter },
        { $set: { company: singleCompanyId } }
      ),
      Employee.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
      Lead.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      Deal.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      Client.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      Contact.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      Proposal.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      Quotation.updateMany(nullTenantFilter, { $set: { tenantCompany: singleCompanyId } }),
      FollowUp.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
      Activity.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
      Project.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
      Announcement.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
      Goal.updateMany(nullCompanyFilter, { $set: { company: singleCompanyId } }),
    ]);

    stats.singleOrgRecovered = singleResults.reduce((sum, r) => sum + (r.modifiedCount || 0), 0);
  }

  const totalChanged = Object.values(stats).reduce((sum, v) => sum + v, 0);
  if (totalChanged > 0) {
    require('./tenantHelper').invalidateTenantCache();
    console.log('[Tenant Backfill Migration] Restored missing workspace links:', stats);
  }
  return stats;
}

module.exports = migrateTenantOwnershipBackfill;
