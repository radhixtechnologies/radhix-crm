const Lead = require('../models/Lead');
const Contact = require('../models/Contact');
const Deal = require('../models/Deal');
const Employee = require('../models/Employee');
const Project = require('../models/Project');
const { hasModulePermission } = require('../middlewares/auth');
const { applyTenantScope } = require('../utils/tenantHelper');

exports.globalSearch = async (req, res) => {
  try {
    const search = String(req.query.q || req.query.search || req.query.query || '').trim();
    if (!search) {
      return res.json({ success: true, data: { leads: [], contacts: [], deals: [], employees: [], projects: [] } });
    }

    const user = req.user;
    const roleSlug = typeof user?.role === 'object' ? user.role?.slug : user?.role || '';
    const isManagerOrAdmin = roleSlug === 'super_admin' || roleSlug === 'admin' || roleSlug.endsWith('_admin') || roleSlug.endsWith('_manager');

    const [canSearchSales, canSearchHrm] = await Promise.all([
      hasModulePermission(user, 'sales'),
      hasModulePermission(user, 'hrm'),
    ]);

    const regex = { $regex: search, $options: 'i' };

    const leadQueryPromise = canSearchSales
      ? applyTenantScope({ isDeleted: { $ne: true }, $or: [{ name: regex }, { email: regex }, { company: regex }] }, user, 'lead')
          .then((q) => Lead.find(q).select('name email company status').limit(8).lean())
      : Promise.resolve([]);

    const contactQueryPromise = canSearchSales
      ? applyTenantScope({ $or: [{ firstName: regex }, { lastName: regex }, { email: regex }, { company: regex }] }, user, 'default')
          .then((q) => Contact.find(q).select('firstName lastName email company').limit(8).lean())
      : Promise.resolve([]);

    const dealQueryPromise = canSearchSales
      ? applyTenantScope({ isDeleted: { $ne: true }, $or: [{ name: regex }, { title: regex }, { company: regex }] }, user, 'deal')
          .then((q) => Deal.find(q).select('name title value stage').limit(8).lean())
      : Promise.resolve([]);

    const employeeQueryPromise = (canSearchHrm || isManagerOrAdmin)
      ? applyTenantScope({ deletedAt: null, $or: [{ firstName: regex }, { lastName: regex }, { employeeId: regex }, { department: regex }, { designation: regex }] }, user, 'employee')
          .then((q) => Employee.find(q).populate('user', 'name email').select('firstName lastName employeeId department designation user').limit(8).lean())
      : Promise.resolve([]);

    const projectQueryPromise = applyTenantScope({ $or: [{ name: regex }, { code: regex }] }, user, 'default')
      .then((q) => Project.find(q).select('name code status priority').limit(8).lean());

    const [leads, contacts, deals, employees, projects] = await Promise.all([
      leadQueryPromise,
      contactQueryPromise,
      dealQueryPromise,
      employeeQueryPromise,
      projectQueryPromise,
    ]);

    res.json({ success: true, data: { leads, contacts, deals, employees, projects } });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
};