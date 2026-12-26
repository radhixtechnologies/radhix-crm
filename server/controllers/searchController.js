const Lead = require('../models/Lead');
const Contact = require('../models/Contact');
const Deal = require('../models/Deal');
const Employee = require('../models/Employee');
const Project = require('../models/Project');
const Invoice = require('../models/Invoice');
const Client = require('../models/Client');
const Task = require('../models/Task');
const { hasModulePermission } = require('../middlewares/auth');
const {
  applyTenantScope,
  isTeamManagerOrAdmin,
  intersectQuery,
  resolveOwnAssigneeIds,
} = require('../utils/tenantHelper');

const escapeRegex = (val) => String(val || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

exports.globalSearch = async (req, res) => {
  try {
    const search = String(req.query.q || req.query.search || req.query.query || '').trim().slice(0, 100);
    if (!search) {
      return res.json({ success: true, data: { leads: [], contacts: [], clients: [], deals: [], employees: [], projects: [], invoices: [], tasks: [] } });
    }

    const user = req.user;
    const isManagerOrAdmin = isTeamManagerOrAdmin(user);

    const [canSearchSales, canSearchHrm, canSearchFinance, identity] = await Promise.all([
      hasModulePermission(user, 'sales'),
      hasModulePermission(user, 'hrm'),
      hasModulePermission(user, 'finance'),
      isManagerOrAdmin ? Promise.resolve({ ownUserId: null, ownEmpId: null, assigneeIds: [] }) : resolveOwnAssigneeIds(user),
    ]);

    const regex = { $regex: escapeRegex(search), $options: 'i' };

    let salesOwnerCond = {};
    let projectOwnerCond = {};
    if (!isManagerOrAdmin) {
      const { ownUserId, ownEmpId, assigneeIds } = identity;
      salesOwnerCond = ownUserId
        ? { $or: [{ assignedTo: { $in: assigneeIds } }, { createdBy: ownUserId }] }
        : { assignedTo: { $in: assigneeIds } };

      const projectConds = [
        ...(ownEmpId ? [{ projectManager: ownEmpId }, { team: ownEmpId }] : []),
        ...(ownUserId ? [{ createdBy: ownUserId }] : []),
      ];
      projectOwnerCond = projectConds.length > 0 ? { $or: projectConds } : { _id: null };
    }

    const withSalesOwner = (q) => (isManagerOrAdmin ? q : intersectQuery(q, salesOwnerCond));

    const leadQueryPromise = canSearchSales
      ? applyTenantScope(withSalesOwner({ isDeleted: { $ne: true }, $or: [{ name: regex }, { email: regex }, { company: regex }] }), user, 'lead')
          .then((q) => Lead.find(q).select('name email company status').limit(8).lean())
      : Promise.resolve([]);

    const contactQueryPromise = canSearchSales
      ? applyTenantScope(withSalesOwner({ $or: [{ firstName: regex }, { lastName: regex }, { email: regex }, { company: regex }] }), user, 'contact')
          .then((q) => Contact.find(q).select('firstName lastName email company').limit(8).lean())
      : Promise.resolve([]);

    const dealQueryPromise = canSearchSales
      ? applyTenantScope(withSalesOwner({ isDeleted: { $ne: true }, $or: [{ name: regex }, { title: regex }, { company: regex }] }), user, 'deal')
          .then((q) => Deal.find(q).select('name title value stage').limit(8).lean())
      : Promise.resolve([]);

    let employeeQueryPromise = Promise.resolve([]);
    if (isManagerOrAdmin) {
      employeeQueryPromise = applyTenantScope(
        { deletedAt: null, $or: [{ firstName: regex }, { lastName: regex }, { employeeId: regex }, { department: regex }, { designation: regex }] },
        user,
        'employee'
      ).then((q) => Employee.find(q).populate('user', 'name email').select('firstName lastName employeeId department designation user').limit(8).lean());
    } else if (canSearchHrm && identity.ownUserId) {
      employeeQueryPromise = applyTenantScope(
        intersectQuery(
          { deletedAt: null, $or: [{ firstName: regex }, { lastName: regex }, { employeeId: regex }, { department: regex }, { designation: regex }] },
          { user: identity.ownUserId }
        ),
        user,
        'employee'
      ).then((q) => Employee.find(q).populate('user', 'name email').select('firstName lastName employeeId department designation user').limit(8).lean());
    }

    const projectQueryPromise = applyTenantScope(
      isManagerOrAdmin
        ? { isArchived: { $ne: true }, $or: [{ name: regex }, { code: regex }] }
        : intersectQuery({ isArchived: { $ne: true }, $or: [{ name: regex }, { code: regex }] }, projectOwnerCond),
      user,
      'default'
    ).then((q) => Project.find(q).select('name code status priority').limit(8).lean());

    const invoiceQueryPromise = canSearchFinance
      ? applyTenantScope(
        { $or: [{ invoiceNumber: regex }, { 'billedTo.name': regex }, { 'billedTo.email': regex }] },
        user,
        'default'
      ).then((q) => Invoice.find(q).populate('client', 'name company').select('invoiceNumber total status dueDate client billedTo').limit(8).lean())
      : Promise.resolve([]);

    const clientQueryPromise = canSearchSales
      ? applyTenantScope(
        withSalesOwner({ isDeleted: { $ne: true }, $or: [{ name: regex }, { company: regex }, { email: regex }, { phone: regex }] }),
        user,
        'client'
      ).then((q) => Client.find(q).select('name company email phone status').limit(8).lean())
      : Promise.resolve([]);

    const taskQueryPromise = applyTenantScope(
      { isDeleted: { $ne: true }, isArchived: { $ne: true }, $or: [{ title: regex }, { description: regex }] },
      user,
      'task'
    ).then((q) => Task.find(q).select('title status priority dueDate').limit(8).lean());

    const [leads, contacts, clients, deals, employees, projects, invoices, tasks] = await Promise.all([
      leadQueryPromise,
      contactQueryPromise,
      clientQueryPromise,
      dealQueryPromise,
      employeeQueryPromise,
      projectQueryPromise,
      invoiceQueryPromise,
      taskQueryPromise,
    ]);

    res.json({ success: true, data: { leads, contacts, clients, deals, employees, projects, invoices, tasks } });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};