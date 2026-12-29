const User = require('../models/User');
const Role = require('../models/Role');
const Session = require('../models/Session');
const generateToken = require('../utils/generateToken');
const AppError = require('../utils/AppError');
const crypto = require('crypto');
const { sendPasswordResetEmail } = require('../utils/emailService');
const syncEmployeeUserRole = require('../utils/syncEmployeeUserRole');
const { getTenantCompanyId, resolveCreatorCompanyId, hydrateUserCompanyPlan, resolveCompanyPlan } = require('../utils/tenantHelper');

/**
 * Authentication Service
 * Handles business logic for authentication operations
 */
class AuthService {
  /**
   * Login user
   * @param {String} email - User email
   * @param {String} password - User password
   * @param {String} ipAddress - Client IP address
   * @param {String} userAgent - Client user agent
   * @returns {Promise<Object>}
   */
  async login(email, password, ipAddress = '', userAgent = '', verificationCode) {
    // Validate email and password
    if (!email || !password) {
      throw new AppError('Please provide email and password', 400);
    }

    const user = await User.findOne({ email: email.toLowerCase() })
      .select('+password')
      .populate({ path: 'company', populate: { path: 'subscription.plan' } });

    if (!user) {
      throw new AppError('Invalid credentials', 401);
    }

    // Check if user is active
    if (!user.isActive) {
      throw new AppError('Your account has been deactivated. Please contact administrator.', 401);
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
      throw new AppError('Invalid credentials', 401);
    }

    const factor = require('./loginFactor');
    if (!await factor.loginAllowed(user._id, verificationCode)) {
      return {
        success: false, requiresTwoFactor: true,
        message: verificationCode ? 'Invalid or already used code. Try a fresh code.' : 'Enter an authenticator or recovery code.',
      };
    }

    await hydrateUserCompanyPlan(user);

    // Lookup employee record (exclude soft-deleted employees)
    const Employee = require('../models/Employee');
    const employee = await Employee.findOne({ user: user._id, deletedAt: null });
    if (employee) {
      const syncedUser = await syncEmployeeUserRole(user._id, employee.department);
      user.role = syncedUser.role;
      user.department = syncedUser.department;
    }

    const role = await Role.findOne({ slug: user.role }).lean();

    // Generate JWT token
    const token = generateToken(user._id);

    // Create session
    const session = await Session.create({
      user: user._id,
      token,
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
    });

    const companyObj = user.company?.toObject ? user.company.toObject() : user.company;
    if (companyObj?.subscription && !Array.isArray(companyObj.subscription?.plan?.allowedModules)) {
      const resolvedPlan = await resolveCompanyPlan(companyObj);
      if (resolvedPlan) {
        companyObj.subscription.plan = resolvedPlan;
      }
    }

    // Return user data without password
    const userData = {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: role || { slug: user.role, name: user.role, modules: [] },
      department: user.department,
      avatar: user.avatar,
      isActive: user.isActive,
      mustChangePassword: Boolean(user.mustChangePassword),
      modulesAccess: user.modulesAccess || {},
      permissionOverrides: user.permissionOverrides || { permissions: {}, functions: {} },
      employeeId: employee?._id || null,
      company: companyObj,
    };

    return {
      success: true,
      token,
      sessionId: session._id,
      data: userData,
    };
  }

  /**
   * Logout user
   * @param {String} token - JWT token
   * @param {String} sessionId - Session ID (optional)
   * @returns {Promise<Object>}
   */
  async logout(token) {
    try {
      await Session.updateMany({ token, isActive: true }, {
        isActive: false, loggedOutAt: new Date(),
      });
      return {
        success: true,
        message: 'Logged out successfully',
      };
    } catch (error) {
      throw new AppError('Error during logout', 500);
    }
  }

  /**
   * Logout from all devices
   * @param {String} userId - User ID
   * @returns {Promise<Object>}
   */
  async logoutAll(userId) {
    try {
      await Session.updateMany(
        { user: userId, isActive: true },
        {
          isActive: false,
          loggedOutAt: new Date(),
        }
      );

      return {
        success: true,
        message: 'Logged out from all devices successfully',
      };
    } catch (error) {
      throw new AppError('Error during logout from all devices', 500);
    }
  }

  /**
   * Get current user
   * @param {String} userId - User ID
   * @returns {Promise<Object>}
   */
  async getCurrentUser(userId) {
    const user = await User.findById(userId)
      .populate({ path: 'company', populate: { path: 'subscription.plan' } });

    if (!user) {
      throw new AppError('User not found', 404);
    }
    await hydrateUserCompanyPlan(user);


    // Get employee record and keep the role aligned with its department.
    const Employee = require('../models/Employee');
    const employee = await Employee.findOne({ user: userId, deletedAt: null });
    if (employee) {
      const syncedUser = await syncEmployeeUserRole(user._id, employee.department);
      user.role = syncedUser.role;
      user.department = syncedUser.department;
    }

    // Return user with employee ID
    const userData = user.toObject();
    if (userData.company?.subscription && !Array.isArray(userData.company.subscription?.plan?.allowedModules)) {
      const resolvedPlan = await resolveCompanyPlan(userData.company);
      if (resolvedPlan) {
        userData.company.subscription.plan = resolvedPlan;
      }
    }
    const role = await Role.findOne({ slug: user.role }).lean();
    userData.role = role || { slug: user.role, name: user.role, modules: [] };
    userData.employeeId = employee?._id || null;

    return {
      success: true,
      data: userData,
    };
  }

  /**
   * Update user profile
   * @param {String} userId - User ID
   * @param {Object} data - Update data
   * @returns {Promise<Object>}
   */
  async updateProfile(userId, data) {
    const allowedFields = ['name', 'email', 'avatar'];
    const fieldsToUpdate = {};

    Object.keys(data).forEach((key) => {
      if (allowedFields.includes(key)) {
        fieldsToUpdate[key] = data[key];
      }
    });

    // Check if email is being changed and if it's already taken
    if (fieldsToUpdate.email) {
      const existingUser = await User.findOne({
        email: fieldsToUpdate.email.toLowerCase(),
        _id: { $ne: userId },
      });

      if (existingUser) {
        throw new AppError('Email already in use', 400);
      }
    }

    const user = await User.findByIdAndUpdate(userId, fieldsToUpdate, {
      new: true,
      runValidators: true,
    });

    return {
      success: true,
      data: user,
      message: 'Profile updated successfully',
    };
  }

  /**
   * Change password
   * @param {String} userId - User ID
   * @param {String} currentPassword - Current password
   * @param {String} newPassword - New password
   * @returns {Promise<Object>}
   */
  async changePassword(userId, currentPassword, newPassword, currentSession) {
    if (!currentPassword || !newPassword) {
      throw new AppError('Please provide current password and new password', 400);
    }

    if (newPassword.length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400);
    }

    const user = await User.findById(userId).select('+password');

    if (!user) {
      throw new AppError('User not found', 404);
    }
    
    await hydrateUserCompanyPlan(user);

    // Check if current password matches
    const isMatch = await user.matchPassword(currentPassword);

    if (!isMatch) {
      throw new AppError('Current password is incorrect', 401);
    }

    // Update password
    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();

    await Session.updateMany({
      user: userId, isActive: true, ...(currentSession && { _id: { $ne: currentSession } }),
    }, { isActive: false, loggedOutAt: new Date() });
    await require('../utils/activityLogger')(userId, 'config_change', 'auth', 'Password');

    return {
      success: true,
      message: 'Password changed successfully',
    };
  }

  /**
   * Forgot password - generate reset token
   * @param {String} email - User email
   * @returns {Promise<Object>}
   */
  async forgotPassword(email) {
    if (!email) {
      throw new AppError('Please provide email address', 400);
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+resetPasswordToken +resetPasswordExpire');

    if (!user) {
      // Don't reveal if user exists or not for security
      return {
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
      };
    }

    // Generate reset token
    const resetToken = crypto.randomBytes(32).toString('hex');
    const resetTokenExpire = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Hash token and save to database
    user.resetPasswordToken = crypto
      .createHash('sha256')
      .update(resetToken)
      .digest('hex');
    user.resetPasswordExpire = new Date(resetTokenExpire);

    await user.save({ validateBeforeSave: false });

    // Send email with reset token
    try {
      // Ensure FRONTEND_URL doesn't have trailing slash
      // Default to Vite's default port (5173) if not specified
      const frontendUrl = (process.env.FRONTEND_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
      // Encode the token to handle special characters in URL
      const encodedToken = encodeURIComponent(resetToken);
      const resetUrl = `${frontendUrl}/reset-password/${encodedToken}`;

      console.log('Password reset URL generated:', resetUrl.replace(/\/reset-password\/[^/]+/, '/reset-password/[TOKEN]'));

      await sendPasswordResetEmail(user.email, user.name, resetUrl);

      return {
        success: true,
        message: 'If an account with that email exists, a password reset link has been sent.',
      };
    } catch (error) {
      // Reset token fields if email fails
      user.resetPasswordToken = undefined;
      user.resetPasswordExpire = undefined;
      await user.save({ validateBeforeSave: false });

      // Enhanced error logging with full SMTP error details
      console.error('Password reset email error in authService:', {
        code: error.code,
        command: error.command,
        response: error.response,
        responseCode: error.responseCode,
        message: error.message,
      });

      // Handle authentication errors (535, EAUTH, etc.)
      if (
        error.code === 'EAUTH' ||
        error.command === 'AUTH' ||
        (error.response && (error.response.includes('535') || error.response.includes('Authentication failed'))) ||
        error.message.includes('535') ||
        error.message.includes('Authentication failed')
      ) {
        throw new AppError(
          `Email authentication failed (535). SMTP Response: ${error.response || error.message}. ` +
          `Please verify your Hostinger SMTP credentials (info@zynextro.com). ` +
          `If authentication still fails, generate a Hostinger SMTP App Password and use it instead of the regular password.`,
          500,
          'EMAIL_AUTH_ERROR'
        );
      }

      // Handle connection errors
      if (error.code === 'ECONNECTION' || error.code === 'ETIMEDOUT' || error.code === 'ECONNRESET') {
        throw new AppError(
          `Failed to connect to Hostinger SMTP server (smtp.hostinger.com:465). ` +
          `Error: ${error.message}. ` +
          `Please check your network connection, firewall settings, and ensure port 465 is not blocked.`,
          500,
          'EMAIL_CONNECTION_ERROR'
        );
      }

      // Handle configuration errors
      if (error.message && error.message.includes('Email service not configured')) {
        throw new AppError(
          'Email service is not configured. Please set up EMAIL_HOST, EMAIL_USER, and EMAIL_PASS in your .env file.',
          500,
          'EMAIL_NOT_CONFIGURED'
        );
      }

      // Generic error handling
      throw new AppError(
        `Email could not be sent: ${error.message || 'Unknown error'}. ` +
        `SMTP Response: ${error.response || 'No response'}. ` +
        `Please check server logs for detailed error information.`,
        500,
        'EMAIL_SEND_ERROR'
      );
    }
  }

  /**
   * Reset password with token
   * @param {String} resetToken - Reset token
   * @param {String} newPassword - New password
   * @returns {Promise<Object>}
   */
  async resetPassword(resetToken, newPassword) {
    if (!resetToken || !newPassword) {
      throw new AppError('Please provide reset token and new password', 400);
    }

    if (newPassword.length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400);
    }

    // Hash token to compare with database
    const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

    // Find user with valid reset token (include fields that are select: false)
    const user = await User.findOne({
      resetPasswordToken: hashedToken,
      resetPasswordExpire: { $gt: Date.now() },
    }).select('+resetPasswordToken +resetPasswordExpire');

    if (!user) {
      throw new AppError('Invalid or expired reset token', 400);
    }

    // Set new password
    user.password = newPassword;
    user.mustChangePassword = false;
    user.resetPasswordToken = undefined;
    user.resetPasswordExpire = undefined;

    await user.save();

    // Invalidate all existing sessions
    await Session.updateMany(
      { user: user._id, isActive: true },
      {
        isActive: false,
        loggedOutAt: new Date(),
      }
    );

    return {
      success: true,
      message: 'Password reset successfully. Please login with your new password.',
    };
  }

  /**
   * Send Email Verification OTP for SaaS Workspace Signup
   */
  async sendSignupOtp(payload = {}) {
    const EmailOtp = require('../models/EmailOtp');
    const { sendEmail } = require('../utils/emailService');

    const emailNorm = String(payload.email || '').trim().toLowerCase();
    const companyName = String(payload.companyName || '').trim() || 'Radhix CRM';
    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      throw new AppError('Please provide a valid work email address', 400);
    }

    const existingUser = await User.findOne({ email: emailNorm }).lean();
    if (existingUser) {
      throw new AppError('An account with this email already exists. Please sign in instead.', 409);
    }

    const smtpConfigured = Boolean(process.env.EMAIL_USER?.trim() && process.env.EMAIL_PASS?.trim());
    if (!smtpConfigured) {
      return {
        success: true,
        requiresOtp: false,
        delivery: 'not_configured',
        message: 'Email verification is skipped because SMTP is not configured on this server.',
      };
    }

    const rawOtp = String(crypto.randomInt(100000, 1000000));
    const otpHash = crypto.createHash('sha256').update(rawOtp).digest('hex');
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await EmailOtp.deleteMany({ email: emailNorm, purpose: 'workspace_signup' });
    await EmailOtp.create({
      email: emailNorm,
      otpHash,
      purpose: 'workspace_signup',
      attempts: 0,
      expiresAt,
    });

    await sendEmail({
      to: emailNorm,
      subject: `${rawOtp} is your Radhix CRM verification code`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto;">
          <h2>Verify Your Email for ${companyName}</h2>
          <p>Use the 6-digit code below to verify your email address and activate your 14-day free trial:</p>
          <div style="font-size: 28px; font-weight: bold; letter-spacing: 6px; padding: 14px 20px; background: #eef2ff; color: #312e81; border-radius: 10px; text-align: center; margin: 18px 0;">
            ${rawOtp}
          </div>
          <p style="font-size: 13px; color: #64748b;">This code expires in 10 minutes.</p>
        </div>
      `,
      text: `Your Radhix CRM verification code is ${rawOtp}. It expires in 10 minutes.`,
    });

    return {
      success: true,
      requiresOtp: true,
      delivery: 'email',
      message: `A 6-digit verification code was sent to ${emailNorm}.`,
    };
  }

  /**
   * Verify Email OTP code cleanly (exported logic for testability)
   */
  async verifySignupOtpCode({ email, otp, EmailOtpModel } = {}) {
    const EmailOtp = EmailOtpModel || require('../models/EmailOtp');
    const emailNorm = String(email || '').trim().toLowerCase();
    const cleanOtp = String(otp || '').trim();

    if (!cleanOtp || !/^\d{6}$/.test(cleanOtp)) {
      throw new AppError('Please enter the 6-digit verification code sent to your email', 400);
    }

    const record = await EmailOtp.findOne({ email: emailNorm, purpose: 'workspace_signup' });
    if (!record) {
      throw new AppError('Verification code not found or already used. Please request a new code.', 400);
    }
    if (new Date(record.expiresAt) <= new Date()) {
      await EmailOtp.deleteOne({ _id: record._id }).catch(() => {});
      throw new AppError('Verification code has expired. Please request a fresh code.', 400);
    }
    if ((record.attempts || 0) >= 5) {
      throw new AppError('Too many wrong verification attempts. Request a new code.', 429);
    }

    const expectedHash = crypto.createHash('sha256').update(cleanOtp).digest('hex');
    if (record.otpHash !== expectedHash) {
      record.attempts = (record.attempts || 0) + 1;
      await record.save();
      throw new AppError('Incorrect verification code. Please check your email and try again.', 400);
    }

    await EmailOtp.deleteOne({ _id: record._id });
    return true;
  }

  /**
   * Self-serve SaaS workspace signup with 14-day free trial provisioning
   */
  async signupWorkspace(data = {}, ipAddress = '', userAgent = '') {
    const Company = require('../models/Company');
    const SubscriptionPlan = require('../models/SubscriptionPlan');
    const PipelineStage = require('../models/PipelineStage');
    const Notification = require('../models/Notification');
    const { ensureDefaultPlans } = require('../controllers/subscriptionController');
    const { INDUSTRY_SUITE_IDS } = require('../utils/subscriptionEntitlements');
    const { ensureEmployeeForUser } = require('../utils/employeeHelper');
    const { sendEmail } = require('../utils/emailService');

    const companyName = String(data.companyName || '').trim();
    const ownerName = String(data.ownerName || data.name || '').trim();
    const emailNorm = String(data.email || '').trim().toLowerCase();
    const password = String(data.password || '').trim();
    const phone = String(data.phone || '').trim();
    const requestedIndustry = String(data.industry || 'general').trim().toLowerCase();
    const requestedPlanSlug = ['starter', 'pro', 'enterprise'].includes(String(data.planSlug || '').toLowerCase())
      ? String(data.planSlug).toLowerCase()
      : 'pro';
    const billingCycle = data.billingCycle === 'yearly' ? 'yearly' : 'monthly';

    if (!companyName || companyName.length < 2) {
      throw new AppError('Business / company name is required (at least 2 characters)', 400);
    }
    if (!ownerName || ownerName.length < 2) {
      throw new AppError('Your full name is required', 400);
    }
    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      throw new AppError('Please provide a valid work email address', 400);
    }
    if (!password || password.length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400);
    }

    const existingUser = await User.findOne({ email: emailNorm });
    if (existingUser) {
      throw new AppError('An account with this email already exists. Please sign in instead.', 409);
    }

    // Enforce Email OTP verification whenever platform SMTP is active
    const smtpConfigured = Boolean(process.env.EMAIL_USER?.trim() && process.env.EMAIL_PASS?.trim());
    if (smtpConfigured) {
      await this.verifySignupOtpCode({ email: emailNorm, otp: data.otp });
    }

    await ensureDefaultPlans();
    const plan = (await SubscriptionPlan.findOne({ slug: requestedPlanSlug })) || (await SubscriptionPlan.findOne());

    const baseSlug = companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'workspace';
    let slug = baseSlug;
    let suffix = 1;
    while (await Company.exists({ slug })) {
      suffix += 1;
      slug = `${baseSlug}-${suffix}`;
    }

    const industry = INDUSTRY_SUITE_IDS.includes(requestedIndustry) ? requestedIndustry : 'general';
    const allowedSuites = (plan?.slug === 'enterprise' || Number(plan?.maxSuites) >= 11)
      ? ['all']
      : (industry !== 'general' ? [industry] : []);

    const user = await User.create({
      name: ownerName,
      email: emailNorm,
      password,
      role: 'admin',
      department: 'Management',
      isActive: true,
      modulesAccess: {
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
    });

    const now = new Date();
    const trialDays = 14;
    const trialEndsAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

    let company;
    try {
      company = await Company.create({
        name: companyName,
        slug,
        email: emailNorm,
        phone,
        industry,
        owner: user._id,
        upiName: companyName,
        branding: {
          companyDisplayName: companyName,
          supportEmail: emailNorm,
          supportPhone: phone,
          brandColor: '#4f46e5',
          accentColor: '#7c3aed',
        },
        subscription: {
          plan: plan?._id,
          planSlug: plan?.slug || requestedPlanSlug,
          status: 'trial',
          billingCycle,
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt,
          allowedSuites,
        },
      });
    } catch (err) {
      await User.findByIdAndDelete(user._id).catch(() => {});
      throw err;
    }

    user.company = company._id;
    await user.save();

    const employee = await ensureEmployeeForUser(user).catch(() => null);
    if (employee && !employee.company) {
      employee.company = company._id;
      await employee.save().catch(() => {});
    }

    const existingStages = await PipelineStage.countDocuments({ company: company._id });
    if (existingStages === 0) {
      await PipelineStage.insertMany([
        { company: company._id, name: 'New Lead', key: 'new', color: '#3b82f6', order: 0 },
        { company: company._id, name: 'Contacted', key: 'contacted', color: '#8b5cf6', order: 1 },
        { company: company._id, name: 'Qualified', key: 'qualified', color: '#10b981', order: 2 },
        { company: company._id, name: 'Proposal Sent', key: 'proposal', color: '#f59e0b', order: 3 },
        { company: company._id, name: 'Negotiation', key: 'negotiation', color: '#ec4899', order: 4 },
        { company: company._id, name: 'Closed Won', key: 'won', color: '#16a34a', order: 5 },
      ]).catch(() => {});
    }

    await Notification.create({
      user: user._id,
      title: `Welcome to ${companyName}!`,
      message: `Your 14-day ${plan?.name || 'Professional'} trial is active until ${trialEndsAt.toLocaleDateString('en-IN')}. Complete the workspace setup checklist to get started.`,
      type: 'success',
      actionUrl: '/subscription',
    }).catch(() => {});

    // Optional sample leads & follow-up when user selects sample explorer mode
    if (data.seedSampleData === true) {
      try {
        const Lead = require('../models/Lead');
        const FollowUp = require('../models/FollowUp');
        const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
        const createdLeads = await Lead.insertMany([
          {
            name: 'Aarav Mehta [Sample Demo]',
            email: 'aarav.sample@example.com',
            phone: '+91 98100 00001',
            company: 'Mehta Infra Ventures',
            industry,
            source: 'website',
            status: 'qualified',
            leadTemperature: 'hot',
            value: 185000,
            notes: [{ content: '[Sample Demo Lead] Exploring annual package. Call scheduled for proposal walkthrough.', addedBy: user._id }],
            tenantCompany: company._id,
            createdBy: user._id,
            assignedTo: employee?._id || null,
          },
          {
            name: 'Priya Nair [Sample Demo]',
            email: 'priya.sample@example.com',
            phone: '+91 98100 00002',
            company: 'BrightFuture Academy',
            industry,
            source: 'referral',
            status: 'contacted',
            leadTemperature: 'warm',
            value: 75000,
            notes: [{ content: '[Sample Demo Lead] Requested pricing brochure and team onboarding details.', addedBy: user._id }],
            tenantCompany: company._id,
            createdBy: user._id,
            assignedTo: employee?._id || null,
          },
          {
            name: 'Vikram Singh [Sample Demo]',
            email: 'vikram.sample@example.com',
            phone: '+91 98100 00003',
            company: 'Metro Retail Stores',
            industry,
            source: 'other',
            status: 'new',
            leadTemperature: 'warm',
            value: 45000,
            notes: [{ content: '[Sample Demo Lead] Fresh inquiry submitted via web capture form.', addedBy: user._id }],
            tenantCompany: company._id,
            createdBy: user._id,
            assignedTo: employee?._id || null,
          },
        ]);

        if (createdLeads[0]) {
          await FollowUp.create({
            type: 'lead',
            relatedId: createdLeads[0]._id,
            title: 'Proposal Walkthrough Call (Sample)',
            description: 'Demo follow-up to help you test your Sales Follow-up & Daily Activity tracker.',
            scheduledDate: tomorrow,
            scheduledTime: '11:00',
            typeOfFollowUp: 'call',
            status: 'pending',
            assignedTo: employee?._id || null,
            createdBy: user._id,
          }).catch(() => {});
        }
      } catch {
        // Never fail signup if optional demo seeding fails
      }
    }

    // Track SaaS referral signup attribution if ?ref=CODE was passed
    const rawRefCode = String(data.referralCode || '').trim().toUpperCase();
    if (rawRefCode && /^[A-Z0-9_-]{4,24}$/.test(rawRefCode)) {
      try {
        const ReferralCode = require('../models/ReferralCode');
        await ReferralCode.findOneAndUpdate(
          { code: rawRefCode, isActive: true },
          { $inc: { signups: 1 } }
        );
      } catch {
        // Never block signup on referral tracking failures
      }
    }

    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    sendEmail({
      to: emailNorm,
      subject: `Your ${companyName} CRM workspace is ready (14-day Free Trial)`,
      html: `<p>Hi ${esc(ownerName)},</p><p>Welcome to <strong>Radhix CRM</strong>! Your workspace <strong>${esc(companyName)}</strong> is active on a 14-day free trial (${esc(plan?.name || 'Professional Suite')}).</p><p>You can manage billing, team members, branding, and industry suites anytime from <strong>My Subscription</strong>.</p>`,
      text: `Hi ${ownerName}, Your Radhix CRM workspace "${companyName}" is active for a 14-day free trial.`,
    }).catch(() => {});

    const token = generateToken(user._id);
    const session = await Session.create({
      user: user._id,
      token,
      ipAddress,
      userAgent,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    const populatedUser = await User.findById(user._id)
      .populate({ path: 'company', populate: { path: 'subscription.plan' } });
    await hydrateUserCompanyPlan(populatedUser);

    const companyObj = populatedUser?.company?.toObject ? populatedUser.company.toObject() : populatedUser?.company;
    if (companyObj?.subscription && !Array.isArray(companyObj.subscription?.plan?.allowedModules)) {
      const resolvedPlan = await resolveCompanyPlan(companyObj);
      if (resolvedPlan) companyObj.subscription.plan = resolvedPlan;
    }

    const role = await Role.findOne({ slug: 'admin' }).lean();
    return {
      success: true,
      statusCode: 201,
      token,
      sessionId: session._id,
      message: 'Workspace created! Welcome to your 14-day free trial.',
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: role || { slug: 'admin', name: 'Admin', modules: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'marketing', 'inventory', 'support', 'reports', 'settings'] },
        department: user.department,
        avatar: user.avatar,
        isActive: true,
        modulesAccess: user.modulesAccess,
        employeeId: employee?._id || null,
        company: companyObj,
      },
    };
  }

  /**
   * Register new user (for super admin)
   * @param {Object} data - User data
   * @param {Object} currentUser - Current user (who is creating)
   * @returns {Promise<Object>}
   */
  async register(data, currentUser) {
    const { name, email, password, role, modulesAccess } = data;

    // Check if user already exists
    const userExists = await User.findOne({ email: email.toLowerCase() });
    if (userExists) {
      throw new AppError('User already exists', 400);
    }

    // Validate role
    if (role && !['super_admin', 'admin', 'employee'].includes(role)) {
      throw new AppError('Invalid role', 400);
    }

    // Only super admin can create admins
    if (role === 'admin' && currentUser.role !== 'super_admin') {
      throw new AppError('Only super admin can create admin users', 403);
    }

    // Only super admin and admin can create employees
    if (role === 'employee' && !['super_admin', 'admin'].includes(currentUser.role)) {
      throw new AppError('Not authorized to create employees', 403);
    }

    // Create user
    const creatorCompanyId = currentUser ? await resolveCreatorCompanyId(currentUser).catch(() => null) : null;
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role: role || 'employee',
      company: creatorCompanyId || null,
      modulesAccess: role === 'admin' ? modulesAccess || {} : {},
    });

    // Return user data without password
    return {
      success: true,
      data: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        modulesAccess: user.modulesAccess,
      },
      message: 'User created successfully',
    };
  }

  /**
   * Verify session
   * @param {String} token - JWT token
   * @param {String} sessionId - Session ID (optional)
   * @returns {Promise<Object>}
   */
  async verifySession(token, sessionId = null) {
    if (sessionId) {
      const session = await Session.findOne({
        _id: sessionId,
        token,
        isActive: true,
        expiresAt: { $gt: new Date() },
      });

      if (!session) {
        throw new AppError('Invalid or expired session', 401);
      }

      return {
        success: true,
        session,
      };
    }

    // If no sessionId, check if any active session exists with this token
    const session = await Session.findOne({
      token,
      isActive: true,
      expiresAt: { $gt: new Date() },
    });

    if (!session) {
      throw new AppError('Invalid or expired session', 401);
    }

    return {
      success: true,
      session,
    };
  }

  /**
   * Get user sessions
   * @param {String} userId - User ID
   * @returns {Promise<Object>}
   */
  async revokeSession(userId, sessionId, current) {
    if (!/^[a-f0-9]{24}$/i.test(sessionId) || String(current) === sessionId.toLowerCase()) {
      throw new AppError('Use Sign out for this device.', 400);
    }
    const result = await Session.updateOne({ user: userId, _id: sessionId, isActive: true }, {
      isActive: false, loggedOutAt: new Date(),
    });
    if (!result.matchedCount) throw new AppError('Active session not found', 404);
    await require('../utils/activityLogger')(userId, 'logout', 'auth', 'Remote session', sessionId);
    return { success: true };
  }

  async getUserSessions(userId, current) {
    const sessions = await Session.find({
      user: userId,
      isActive: true,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .select('userAgent createdAt expiresAt').lean();

    return {
      success: true,
      data: sessions.map(row => ({ ...row, current: String(row._id) === String(current) })),
    };
  }

  /**
   * Get user permissions based on role
   * @param {Object} user - User object
   * @returns {Object}
   */
  async getUserPermissions(user) {
    const permissions = {
      canAccessEmployee: false,
      canAccessFinance: false,
      canAccessSales: false,
      canAccessHRM: false,
      canAccessDashboard: false,
      canAccessSettings: false,
    };

    const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;
    let roleModules = typeof user.role === 'object' && Array.isArray(user.role?.modules) ? user.role.modules : [];
    if (roleModules.length === 0 && roleSlug && roleSlug !== 'super_admin') {
      const roleDoc = await Role.findOne({ slug: roleSlug }).select('modules').lean();
      if (Array.isArray(roleDoc?.modules)) {
        roleModules = roleDoc.modules;
      }
    }

    const explicitAccess = user.modulesAccess || {};

    if (roleSlug === 'super_admin' || explicitAccess.all === true) {
      permissions.canAccessEmployee = true;
      permissions.canAccessFinance = true;
      permissions.canAccessSales = true;
      permissions.canAccessHRM = true;
      permissions.canAccessDashboard = true;
      permissions.canAccessSettings = roleSlug === 'super_admin';
    } else if (roleSlug === 'admin') {
      permissions.canAccessEmployee = true;
      permissions.canAccessDashboard = true;
      permissions.canAccessFinance = explicitAccess.finance === true;
      permissions.canAccessSales = explicitAccess.sales === true;
      permissions.canAccessHRM = explicitAccess.hrm === true;
      permissions.canAccessSettings = explicitAccess.settings === true;
    } else if (roleModules.length > 0) {
      permissions.canAccessEmployee = roleModules.includes('employee') || explicitAccess.employee === true;
      permissions.canAccessFinance = roleModules.includes('finance') || explicitAccess.finance === true;
      permissions.canAccessSales = roleModules.includes('sales') || explicitAccess.sales === true;
      permissions.canAccessHRM = roleModules.includes('hrm') || explicitAccess.hrm === true;
      permissions.canAccessDashboard = roleModules.includes('dashboard') || explicitAccess.dashboard === true;
      permissions.canAccessSettings = roleModules.includes('settings') || explicitAccess.settings === true;
    } else {
      permissions.canAccessEmployee = true;
    }

    return permissions;
  }

  async _resolvePasswordResetTarget(userId, currentUser, actionLabel = 'reset passwords') {
    const callerRole = typeof currentUser?.role === 'object' ? currentUser.role?.slug : currentUser?.role;
    if (!['super_admin', 'admin'].includes(callerRole)) {
      throw new AppError(`Not authorized to ${actionLabel}`, 403);
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }

    if (!user.company) {
      const Company = require('../models/Company');
      const owned = await Company.findOne({ owner: user._id });
      if (owned) {
        user.company = owned._id;
        await User.findByIdAndUpdate(user._id, { company: owned._id });
      }
    }

    if (callerRole === 'admin') {
      if (user.role === 'super_admin' || (user.role === 'admin' && String(user._id) !== String(currentUser._id))) {
        throw new AppError('Admins can only reset passwords for employees in their organization', 403);
      }
      const callerCompanyId = await getTenantCompanyId(currentUser);
      if (callerCompanyId && String(user.company || '') !== String(callerCompanyId)) {
        throw new AppError('Not authorized to reset passwords outside your organization', 403);
      }
    }

    return user;
  }

  /**
   * Admin reset user password (without email)
   * @param {String} userId - User ID to reset
   * @param {String} newPassword - New password (optional, generates temporary if not provided)
   * @param {Object} currentUser - Current admin user
   * @returns {Promise<Object>}
   */
  async adminResetPassword(userId, newPassword = null, currentUser) {
    const user = await this._resolvePasswordResetTarget(userId, currentUser, 'reset passwords');

    // Generate temporary password if not provided
    let tempPassword = null;
    if (!newPassword) {
      tempPassword = crypto.randomBytes(6).toString('hex'); // 12-character temporary password
      newPassword = tempPassword;
    }

    if (String(newPassword).length < 6) {
      throw new AppError('Password must be at least 6 characters long', 400);
    }

    // Update password
    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();

    // Invalidate all existing sessions
    await Session.updateMany(
      { user: user._id, isActive: true },
      {
        isActive: false,
        loggedOutAt: new Date(),
      }
    );

    return {
      success: true,
      message: 'Password reset successfully',
      ...(tempPassword && { temporaryPassword: tempPassword }),
      credentials: {
        userId: user._id,
        name: user.name,
        email: user.email,
        password: newPassword,
      },
    };
  }

  /**
   * Generate temporary password for user
   * @param {String} userId - User ID
   * @param {Object} currentUser - Current admin user
   * @returns {Promise<Object>}
   */
  async generateTemporaryPassword(userId, currentUser) {
    const user = await this._resolvePasswordResetTarget(userId, currentUser, 'generate temporary passwords');

    // Generate readable, strong temporary password (12 characters)
    const tempPassword = crypto.randomBytes(6).toString('hex');

    // Update password
    user.password = tempPassword;
    user.mustChangePassword = true;
    await user.save();

    // Invalidate all existing sessions
    await Session.updateMany(
      { user: user._id, isActive: true },
      {
        isActive: false,
        loggedOutAt: new Date(),
      }
    );

    return {
      success: true,
      temporaryPassword: tempPassword,
      message: 'Temporary password generated successfully',
      credentials: {
        userId: user._id,
        name: user.name,
        email: user.email,
        password: tempPassword,
      },
    };
  }
}

module.exports = new AuthService();
