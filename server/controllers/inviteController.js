const crypto = require('crypto');
const mongoose = require('mongoose');
const TeamInvite = require('../models/TeamInvite');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Company = require('../models/Company');
const Role = require('../models/Role');
const Session = require('../models/Session');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const generateToken = require('../utils/generateToken');
const { sendEmail } = require('../utils/emailService');
const { ensureEmployeeForUser } = require('../utils/employeeHelper');
const {
  resolveCreatorCompanyId,
  getTenantCompanyId,
  hydrateUserCompanyPlan,
  resolveCompanyPlan,
  invalidateTenantCache,
} = require('../utils/tenantHelper');

const hashToken = (token) => crypto.createHash('sha256').update(String(token || '')).digest('hex');

const DEFAULT_DEPT_BY_ROLE = {
  sales_employee: 'Sales',
  sales_manager: 'Sales',
  hrm_employee: 'HR',
  hrm_manager: 'HR',
  finance_employee: 'Finance',
  operations_employee: 'Operations',
  admin: 'Management',
  employee: 'IT',
};

const MODULES_BY_ROLE = {
  sales_employee: { dashboard: true, employee: true, sales: true },
  sales_manager: { dashboard: true, employee: true, sales: true, marketing: true, reports_analytics: true },
  hrm_employee: { dashboard: true, employee: true, hrm: true },
  hrm_manager: { dashboard: true, employee: true, hrm: true, reports_analytics: true },
  finance_employee: { dashboard: true, employee: true, finance: true },
  operations_employee: { dashboard: true, employee: true, operations: true },
  admin: {
    all: true,
    employee: true,
    dashboard: true,
    sales: true,
    hrm: true,
    finance: true,
    marketing: true,
    inventory: true,
    support: true,
    reports_analytics: true,
    settings: true,
  },
  employee: { dashboard: true, employee: true },
};

exports.createInvite = async (req, res) => {
  try {
    const roleSlugCaller = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    let companyId = await resolveCreatorCompanyId(req.user);
    if (!companyId && roleSlugCaller === 'super_admin' && mongoose.isValidObjectId(req.body?.companyId)) {
      companyId = req.body.companyId;
    }

    if (!companyId) {
      return res.status(400).json({ success: false, message: 'A company workspace is required to send team invites' });
    }

    const emailNorm = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    const roleSlug = Object.prototype.hasOwnProperty.call(MODULES_BY_ROLE, req.body?.roleSlug)
      ? req.body.roleSlug
      : 'sales_employee';
    const department = req.body?.department || DEFAULT_DEPT_BY_ROLE[roleSlug] || 'Sales';
    const designation = String(req.body?.designation || '').trim();

    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      return res.status(400).json({ success: false, message: 'Valid colleague email is required' });
    }

    const existingUser = await User.findOne({ email: emailNorm }).lean();
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: `An account with email "${emailNorm}" already exists in the system`,
      });
    }

    const company = await Company.findById(companyId).populate('subscription.plan');
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    // Enforce seat limit across existing active staff + active pending invites
    const plan = company.subscription?.plan || await SubscriptionPlan.findOne({ slug: company.subscription?.planSlug || 'starter' });
    const maxEmployees = plan?.limits?.maxEmployees ?? (company.subscription?.planSlug === 'starter' ? 5 : 25);
    const [activeStaffCount, pendingInvitesCount] = await Promise.all([
      Employee.countDocuments({ company: company._id, status: { $ne: 'terminated' } }),
      TeamInvite.countDocuments({
        company: company._id,
        status: 'pending',
        email: { $ne: emailNorm },
        expiresAt: { $gt: new Date() },
      }),
    ]);

    if (activeStaffCount + pendingInvitesCount >= maxEmployees) {
      return res.status(403).json({
        success: false,
        message: `Seat Quota Reached: Your ${plan?.name || 'current'} plan allows up to ${maxEmployees} members (including pending invites). Upgrade your plan to invite more teammates.`,
      });
    }

    // Revoke earlier pending invites for this email in same workspace
    await TeamInvite.updateMany(
      { company: company._id, email: emailNorm, status: 'pending' },
      { $set: { status: 'revoked' } }
    );

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await TeamInvite.create({
      company: company._id,
      email: emailNorm,
      name,
      roleSlug,
      department,
      designation,
      tokenHash,
      invitedBy: req.user._id,
      expiresAt,
    });

    const configuredOrigin = (process.env.FRONTEND_URL || '')
      .split(',')
      .map((s) => s.trim())
      .find(Boolean);
    const originBase = req.get('origin') || configuredOrigin || `${req.protocol}://${req.get('host')}`;
    const inviteUrl = `${originBase.replace(/\/$/, '')}/accept-invite/${rawToken}`;

    let emailSent = false;
    try {
      await sendEmail({
        companyId: company._id,
        to: emailNorm,
        subject: `You're invited to join ${company.branding?.companyDisplayName || company.name} on Radhix CRM`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2>Join ${company.branding?.companyDisplayName || company.name}</h2>
            <p>Hi ${name || 'there'},</p>
            <p><strong>${req.user.name || 'Workspace Admin'}</strong> has invited you to join <strong>${company.name}</strong> as <strong>${roleSlug.replace(/_/g, ' ')}</strong>.</p>
            <p style="margin: 24px 0;">
              <a href="${inviteUrl}" style="display: inline-block; padding: 12px 24px; background: #4f46e5; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold;">
                Accept Invite &amp; Set Password
              </a>
            </p>
            <p style="font-size: 13px; color: #64748b;">Or copy this link: ${inviteUrl}</p>
            <p style="font-size: 12px; color: #94a3b8;">This invitation expires in 7 days.</p>
          </div>
        `,
        text: `You have been invited to join ${company.name}. Accept here: ${inviteUrl}`,
      });
      emailSent = true;
    } catch {
      emailSent = false;
    }

    res.status(201).json({
      success: true,
      message: emailSent
        ? `Invitation sent to ${emailNorm}!`
        : `Invite link generated for ${emailNorm}. Share the link directly if email SMTP is not configured.`,
      data: {
        invite: {
          _id: invite._id,
          email: invite.email,
          name: invite.name,
          roleSlug: invite.roleSlug,
          department: invite.department,
          designation: invite.designation,
          status: invite.status,
          expiresAt: invite.expiresAt,
          createdAt: invite.createdAt,
        },
        inviteUrl,
        emailSent,
      },
    });
  } catch (error) {
    console.error('Error creating team invite:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create team invite' });
  }
};

exports.listInvites = async (req, res) => {
  try {
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    const filter = {};
    if (roleSlug !== 'super_admin') {
      const companyId = await getTenantCompanyId(req.user);
      if (!companyId) return res.json({ success: true, data: [] });
      filter.company = companyId;
    }

    const invites = await TeamInvite.find(filter)
      .populate('invitedBy', 'name email')
      .select('-tokenHash')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: invites });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load invitations' });
  }
};

exports.revokeInvite = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid invitation id' });
    }
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    const filter = { _id: id };
    if (roleSlug !== 'super_admin') {
      const companyId = await getTenantCompanyId(req.user);
      filter.company = companyId || new mongoose.Types.ObjectId();
    }

    const invite = await TeamInvite.findOneAndUpdate(
      filter,
      { $set: { status: 'revoked' } },
      { new: true }
    ).select('-tokenHash');

    if (!invite) {
      return res.status(404).json({ success: false, message: 'Invitation not found' });
    }

    res.json({ success: true, message: 'Invitation revoked', data: invite });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to revoke invitation' });
  }
};

exports.getInviteDetails = async (req, res) => {
  try {
    const tokenHash = hashToken(req.params.token);
    const invite = await TeamInvite.findOne({ tokenHash })
      .populate('company', 'name industry branding.logo branding.companyDisplayName')
      .lean();

    if (!invite) {
      return res.status(404).json({ success: false, message: 'Invalid or unknown invitation link' });
    }
    if (invite.status !== 'pending' || new Date(invite.expiresAt) <= new Date()) {
      return res.status(410).json({
        success: false,
        message: `This invitation has ${invite.status === 'accepted' ? 'already been accepted' : 'expired or been revoked'}.`,
      });
    }

    res.json({
      success: true,
      data: {
        email: invite.email,
        name: invite.name,
        roleSlug: invite.roleSlug,
        department: invite.department,
        designation: invite.designation,
        expiresAt: invite.expiresAt,
        companyName: invite.company?.branding?.companyDisplayName || invite.company?.name || 'Workspace',
        companyLogo: invite.company?.branding?.logo || '',
        industry: invite.company?.industry || 'general',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Unable to verify invitation' });
  }
};

exports.acceptInvite = async (req, res) => {
  try {
    const tokenHash = hashToken(req.params.token);
    const invite = await TeamInvite.findOne({ tokenHash }).populate({
      path: 'company',
      populate: { path: 'subscription.plan' },
    });

    if (!invite) {
      return res.status(404).json({ success: false, message: 'Invalid or unknown invitation link' });
    }
    if (invite.status !== 'pending' || new Date(invite.expiresAt) <= new Date()) {
      return res.status(410).json({ success: false, message: 'This invitation is no longer active' });
    }

    const password = String(req.body?.password || '').trim();
    const name = String(req.body?.name || invite.name || '').trim();
    if (!name || name.length < 2) {
      return res.status(400).json({ success: false, message: 'Your full name is required' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long' });
    }

    const existingUser = await User.findOne({ email: invite.email }).lean();
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }

    const user = await User.create({
      name,
      email: invite.email,
      password,
      role: invite.roleSlug,
      department: invite.department,
      company: invite.company._id,
      isActive: true,
      modulesAccess: MODULES_BY_ROLE[invite.roleSlug] || MODULES_BY_ROLE.employee,
    });

    const employee = await ensureEmployeeForUser(user).catch(() => null);
    if (employee) {
      employee.company = invite.company._id;
      if (invite.department) employee.department = invite.department;
      if (invite.designation) employee.designation = invite.designation;
      await employee.save().catch(() => {});
    }

    invite.status = 'accepted';
    invite.acceptedAt = new Date();
    await invite.save();
    invalidateTenantCache(invite.company._id);

    const token = generateToken(user._id);
    const session = await Session.create({
      user: user._id,
      token,
      ipAddress: req.ip,
      userAgent: req.get('user-agent'),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const hydratedUser = await User.findById(user._id).populate({
      path: 'company',
      populate: { path: 'subscription.plan' },
    });
    await hydrateUserCompanyPlan(hydratedUser);
    const companyObj = hydratedUser?.company?.toObject ? hydratedUser.company.toObject() : hydratedUser?.company;
    if (companyObj?.subscription && !Array.isArray(companyObj.subscription?.plan?.allowedModules)) {
      const resolvedPlan = await resolveCompanyPlan(companyObj);
      if (resolvedPlan) companyObj.subscription.plan = resolvedPlan;
    }

    const role = await Role.findOne({ slug: user.role }).lean();
    res.status(201).json({
      success: true,
      message: `Welcome to ${invite.company?.name}! Your account is active.`,
      token,
      sessionId: session._id,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: role || { slug: user.role, name: user.role, modules: [] },
        department: user.department,
        avatar: user.avatar,
        isActive: true,
        modulesAccess: user.modulesAccess,
        employeeId: employee?._id || null,
        company: companyObj,
      },
    });
  } catch (error) {
    console.error('Error accepting team invite:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to accept invitation' });
  }
};
