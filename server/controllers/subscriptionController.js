const mongoose = require('mongoose');
const { getTenantUserAndEmployeeIds, hydrateUserCompanyPlan } = require('../utils/tenantHelper');
const SubscriptionPlan = require('../models/SubscriptionPlan');
const Company = require('../models/Company');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Lead = require('../models/Lead');
const Branch = require('../models/Branch');
const SubscriptionPayment = require('../models/SubscriptionPayment');
const Coupon = require('../models/Coupon');
const { getRazorpayCredentials, requestRazorpay, verifyHmacSignature } = require('../utils/razorpay');
const { INDUSTRY_SUITE_IDS } = require('../utils/subscriptionEntitlements');
const { getTenantStorageUsageBytes } = require('../utils/tenantStorage');

const DEFAULT_PLANS = [
  {
    name: 'Starter Plan',
    slug: 'starter',
    tagline: 'Ideal for small agencies, clinics, institutes and startups getting started',
    priceMonthly: 999,
    priceYearly: 9990,
    currency: 'INR',
    isPopular: false,
    isActive: true,
    features: [
      'Up to 5 Team Members',
      'Up to 1,000 Active Leads',
      '1 Specialized Industry Suite (e.g. Real Estate or Coaching)',
      'Core Sales CRM & Attendance Tracking',
      'Standard Quotation & Invoicing',
      'Community & Email Support',
    ],
    limits: {
      maxEmployees: 5,
      maxLeads: 1000,
      maxStorageGB: 5,
      maxBranches: 1,
    },
    maxSuites: 1,
    allowedSuites: ['all'],
    allowedModules: ['dashboard', 'employee', 'sales', 'hrm', 'finance'],
  },
  {
    name: 'Professional Suite',
    slug: 'pro',
    tagline: 'Best for growing multi-department businesses that need full automation',
    priceMonthly: 2999,
    priceYearly: 29990,
    currency: 'INR',
    isPopular: true,
    isActive: true,
    features: [
      'Up to 25 Team Members',
      'Up to 10,000 Active Leads',
      'Up to 3 Specialized Industry Suites',
      'Full HRM (Recruitment, Policies, Appraisals)',
      'Complete Finance & Payroll Processing',
      'WhatsApp Click-to-Chat & Template Engine',
      'Dynamic UPI QR Codes on Invoices',
      'Priority Support',
    ],
    limits: {
      maxEmployees: 25,
      maxLeads: 10000,
      maxStorageGB: 25,
      maxBranches: 3,
    },
    maxSuites: 3,
    allowedSuites: ['all'],
    allowedModules: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics'],
  },
  {
    name: 'Enterprise Scale',
    slug: 'enterprise',
    tagline: 'For established firms, hospital chains, real estate developers and conglomerates',
    priceMonthly: 7999,
    priceYearly: 79990,
    currency: 'INR',
    isPopular: false,
    isActive: true,
    features: [
      'Unlimited Team Members',
      'Unlimited Leads & Contacts',
      'All 11 Industry Suites Unlocked',
      'AI Lead Scoring & Automated Workflows',
      'Public Embeddable Lead Capture Widgets',
      'Custom Role Permissions & Multi-Branch Hub',
      'Dedicated Account Manager & 99.9% SLA',
      'Custom Domain & Brand Whitelabeling',
    ],
    limits: {
      maxEmployees: 100000,
      maxLeads: 5000000,
      maxStorageGB: 200,
      maxBranches: 100,
    },
    maxSuites: 11,
    allowedSuites: ['all'],
    allowedModules: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics', 'settings'],
  },
];

// Helper to seed plans if collection is empty
const ensureDefaultPlans = async () => {
  const count = await SubscriptionPlan.countDocuments();
  if (count === 0) {
    await SubscriptionPlan.insertMany(DEFAULT_PLANS);
    console.log('[SaaS Engine] Default subscription plans seeded successfully.');
  } else {
    // Keep untouched seeded catalog entitlements and quotas aligned unless customized by SuperAdmin.
    for (const dp of DEFAULT_PLANS) {
      const existing = await SubscriptionPlan.findOne({ slug: dp.slug }).select('_id isCustomized').lean();
      if (!existing) {
        await SubscriptionPlan.create(dp);
      } else if (!existing.isCustomized) {
        await SubscriptionPlan.updateOne(
          { _id: existing._id },
          {
            $set: {
              features: dp.features,
              maxSuites: dp.maxSuites,
              allowedSuites: dp.allowedSuites,
              allowedModules: dp.allowedModules,
              'limits.maxBranches': dp.limits.maxBranches,
              'limits.maxEmployees': dp.limits.maxEmployees,
              'limits.maxLeads': dp.limits.maxLeads,
              'limits.maxStorageGB': dp.limits.maxStorageGB,
            },
          }
        );
      }
    }
  }

  // Repair any custom or legacy plans missing empty allowedModules or core employee/dashboard access
  await SubscriptionPlan.updateMany(
    { $or: [{ allowedModules: { $exists: false } }, { allowedModules: { $size: 0 } }] },
    { $set: { allowedModules: DEFAULT_PLANS[0].allowedModules } }
  );
  await SubscriptionPlan.updateMany(
    { allowedModules: { $nin: ['all', 'employee'] } },
    { $addToSet: { allowedModules: { $each: ['dashboard', 'employee'] } } }
  );
};
exports.ensureDefaultPlans = ensureDefaultPlans;

// Helper to get or create company for current user
const getOrCreateCompanyForUser = async (user) => {
  await hydrateUserCompanyPlan(user);
  if (user.company) {
    const existing = await Company.findById(user.company?._id || user.company).populate('subscription.plan');
    if (existing) return existing;
  }

  // Only company owners / admins should auto-provision an organization workspace
  const roleSlug = typeof user.role === 'object' ? user.role?.slug : user.role;
  if (roleSlug && !['super_admin', 'admin'].includes(roleSlug)) {
    const err = new Error('Your account is not linked to a company workspace yet.');
    err.statusCode = 403;
    throw err;
  }

  // Create default company
  await ensureDefaultPlans();
  const proPlan = await SubscriptionPlan.findOne({ slug: 'pro' }) || await SubscriptionPlan.findOne();

  const newCompany = await Company.create({
    name: `${user.name}'s Organization`,
    email: user.email,
    owner: user._id,
    upiId: 'merchant@upi',
    upiName: user.name,
    subscription: {
      plan: proPlan?._id,
      planSlug: proPlan?.slug || 'pro',
      status: 'trial',
      billingCycle: 'monthly',
      trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14-day trial
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      allowedSuites: [],
    },
  });

  user.company = newCompany._id;
  await User.findByIdAndUpdate(user._id, { company: newCompany._id });

  return newCompany;
};

// Public/Protected: Get all active plans
exports.getPlans = async (req, res) => {
  try {
    await ensureDefaultPlans();
    const plans = await SubscriptionPlan.find({ isActive: true }).sort({ priceMonthly: 1 });
    res.json({ success: true, data: plans });
  } catch (error) {
    console.error('Error fetching plans:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch subscription plans' });
  }
};

// Protected: Get current company subscription and live usage metrics
exports.getMySubscription = async (req, res) => {
  try {
    const company = await getOrCreateCompanyForUser(req.user);
    const plan = await SubscriptionPlan.findOne({ slug: company.subscription.planSlug }) ||
      await SubscriptionPlan.findById(company.subscription.plan) ||
      DEFAULT_PLANS[1];

    // Calculate tenant-isolated usage statistics
    const { userIds: tenantUserIds, employeeIds: tenantEmployeeIds } = await getTenantUserAndEmployeeIds(company._id);
    const employeeCount = await Employee.countDocuments({
      status: { $ne: 'terminated' },
      $or: [{ company: company._id }, { user: { $in: tenantUserIds } }],
    });
    const leadCount = await Lead.countDocuments({
      isDeleted: { $ne: true },
      $or: [
        { tenantCompany: company._id },
        { createdBy: { $in: tenantUserIds } },
        ...(tenantEmployeeIds.length || tenantUserIds.length ? [{ assignedTo: { $in: [...tenantEmployeeIds, ...tenantUserIds] } }] : []),
      ],
    });

    const branchCount = await Branch.countDocuments({ company: company._id, isActive: true });
    const maxBranches = plan.limits?.maxBranches || (plan.slug === 'enterprise' ? 100 : plan.slug === 'pro' ? 3 : 1);
    const maxStorageGB = plan.limits?.maxStorageGB ?? 5;
    const storageUsedBytes = await getTenantStorageUsageBytes(company._id);
    const storageUsedGB = storageUsedBytes / (1024 ** 3);

    // Calculate days remaining
    const now = new Date();
    const endDate = company.subscription.status === 'trial'
      ? company.subscription.trialEndsAt
      : company.subscription.currentPeriodEnd;
    const daysRemaining = Math.max(0, Math.ceil((new Date(endDate) - now) / (1000 * 60 * 60 * 24)));

    res.json({
      success: true,
      data: {
        company: {
          _id: company._id,
          name: company.name,
          email: company.email,
          phone: company.phone,
          logo: company.logo,
          industry: company.industry,
          upiId: company.upiId,
          upiName: company.upiName,
          address: company.address,
          gstin: company.gstin,
        },
        subscription: company.subscription,
        plan: {
          name: plan.name,
          slug: plan.slug,
          priceMonthly: plan.priceMonthly,
          priceYearly: plan.priceYearly,
          currency: plan.currency,
          features: plan.features,
          limits: plan.limits,
          allowedSuites: plan.allowedSuites,
          maxSuites: plan.maxSuites,
        },
        usage: {
          employees: {
            current: employeeCount,
            limit: plan.limits?.maxEmployees || 25,
            percentage: Math.min(100, Math.round((employeeCount / (plan.limits?.maxEmployees || 25)) * 100)),
          },
          leads: {
            current: leadCount,
            limit: plan.limits?.maxLeads || 10000,
            percentage: Math.min(100, Math.round((leadCount / (plan.limits?.maxLeads || 10000)) * 100)),
          },
          branches: {
            current: branchCount,
            limit: maxBranches,
            percentage: Math.min(100, Math.round((branchCount / maxBranches) * 100)),
          },
          storage: {
            currentGB: Number(storageUsedGB.toFixed(2)),
            limitGB: maxStorageGB,
            percentage: Math.min(100, Math.round((storageUsedGB / maxStorageGB) * 100)),
          },
          daysRemaining,
          isExpiringSoon: daysRemaining <= 3,
        },
      },
    });
  } catch (error) {
    console.error('Error fetching subscription details:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch subscription details' });
  }
};

// Protected: Update company profile & UPI payment details
exports.updateCompanySettings = async (req, res) => {
  try {
    const company = await getOrCreateCompanyForUser(req.user);
    const { name, email, phone, industry, upiId, upiName, address, gstin, logo, allowedSuites } = req.body;

    if (name) company.name = name.trim();
    if (email) company.email = email.trim();
    if (phone) company.phone = phone.trim();
    if (industry) company.industry = industry;
    if (upiId !== undefined) company.upiId = upiId.trim();
    if (upiName !== undefined) company.upiName = upiName.trim();
    if (gstin !== undefined) company.gstin = gstin.trim();
    if (logo !== undefined) company.logo = logo;
    if (address) company.address = { ...company.address, ...address };
    if (allowedSuites !== undefined) {
      if (!Array.isArray(allowedSuites)) {
        return res.status(400).json({ success: false, message: 'Industry suite selection must be a list' });
      }

      const selectedSuites = [...new Set(allowedSuites.map((suite) => String(suite || '').toLowerCase().trim()).filter(Boolean))];
      const plan = company.subscription?.plan;
      const maxSuites = Number(plan?.maxSuites) || 1;
      const planSuites = Array.isArray(plan?.allowedSuites) ? plan.allowedSuites : [];
      if (
        selectedSuites.includes('all') ||
        selectedSuites.some((suite) => !INDUSTRY_SUITE_IDS.includes(suite)) ||
        selectedSuites.length > maxSuites ||
        selectedSuites.some((suite) => !planSuites.includes('all') && !planSuites.includes(suite))
      ) {
        return res.status(400).json({
          success: false,
          message: `Your plan allows up to ${maxSuites} selected industry suite(s)`,
        });
      }
      company.subscription.allowedSuites = selectedSuites;
      if (selectedSuites.length === 0 && INDUSTRY_SUITE_IDS.includes(String(company.industry || '').toLowerCase().trim())) {
        company.industry = 'general';
      } else if (selectedSuites.length > 0 && !selectedSuites.includes(String(company.industry || '').toLowerCase().trim())) {
        company.industry = selectedSuites[0];
      }
    }

    await company.save();

    res.json({
      success: true,
      message: 'Company settings updated successfully',
      data: company,
    });
  } catch (error) {
    console.error('Error updating company settings:', error);
    res.status(500).json({ success: false, message: 'Failed to update company settings' });
  }
};

const addBillingPeriod = (startDate, billingCycle) => {
  const endDate = new Date(startDate);
  if (billingCycle === 'yearly') {
    endDate.setFullYear(endDate.getFullYear() + 1);
  } else {
    endDate.setMonth(endDate.getMonth() + 1);
  }
  return endDate;
};

const activateSubscriptionForPayment = async ({ orderId, paymentId, amountPaise, currency }) => {
  const payment = await SubscriptionPayment.findOne({ orderId });
  if (!payment) {
    const error = new Error('Subscription payment order was not found');
    error.statusCode = 404;
    throw error;
  }
  if (payment.amountPaise !== amountPaise || payment.currency !== currency) {
    const error = new Error('Payment amount or currency does not match the order');
    error.statusCode = 400;
    throw error;
  }
  if (payment.status === 'paid' && payment.paymentId === paymentId) {
    return { status: 'paid', companyId: payment.company };
  }

  const staleProcessingBefore = new Date(Date.now() - 5 * 60 * 1000);
  const claimedPayment = await SubscriptionPayment.findOneAndUpdate(
    {
      orderId,
      $or: [
        { status: 'created' },
        { status: 'processing', updatedAt: { $lt: staleProcessingBefore } },
      ],
    },
    { $set: { status: 'processing', paymentId } },
    { new: true }
  );
  if (!claimedPayment) {
    const currentPayment = await SubscriptionPayment.findOne({ orderId });
    if (currentPayment?.status === 'paid' && currentPayment.paymentId === paymentId) {
      return { status: 'paid', companyId: currentPayment.company };
    }
    return { status: 'processing', companyId: payment.company };
  }

  try {
    const company = await Company.findById(claimedPayment.company);
    if (!company) {
      const error = new Error('Workspace for this payment no longer exists');
      error.statusCode = 404;
      throw error;
    }

    if (company.subscription?.lastPaymentOrderId !== orderId) {
      const plan = await SubscriptionPlan.findById(claimedPayment.plan);
      if (!plan) {
        const error = new Error('The purchased subscription plan no longer exists');
        error.statusCode = 409;
        throw error;
      }

      const now = new Date();
      const currentEnd = company.subscription?.currentPeriodEnd
        ? new Date(company.subscription.currentPeriodEnd)
        : now;
      const periodStart = company.subscription?.status === 'active' && currentEnd > now ? currentEnd : now;

      company.subscription.plan = plan._id;
      company.subscription.planSlug = plan.slug;
      company.subscription.status = 'active';
      company.subscription.billingCycle = claimedPayment.billingCycle;
      company.subscription.currentPeriodStart = periodStart;
      company.subscription.currentPeriodEnd = addBillingPeriod(periodStart, claimedPayment.billingCycle);
      company.subscription.allowedSuites = company.subscription.allowedSuites?.includes('all')
        ? ['all']
        : (company.subscription.allowedSuites || []).filter((suite) => suite !== 'all');
      company.subscription.lastPaymentOrderId = orderId;
      company.subscription.lastReminderType = '';
      company.subscription.lastReminderSentAt = null;
      await company.save();
    }

    if (claimedPayment.couponCode) {
      await Coupon.updateOne(
        { code: claimedPayment.couponCode },
        { $inc: { usedCount: 1 } }
      ).catch(() => {});
    }

    await SubscriptionPayment.updateOne(
      { _id: claimedPayment._id, status: 'processing', paymentId },
      { $set: { status: 'paid', paidAt: new Date() } }
    );
    return { status: 'paid', companyId: claimedPayment.company };
  } catch (error) {
    await SubscriptionPayment.updateOne(
      { _id: claimedPayment._id, status: 'processing', paymentId },
      { $set: { status: 'created' }, $unset: { paymentId: 1 } }
    );
    throw error;
  }
};

const computeCouponDiscount = ({ coupon, planSlug, originalAmount }) => {
  if (!coupon) {
    return { valid: false, message: 'Promo code not found' };
  }
  if (!coupon.isActive) {
    return { valid: false, message: 'This promo code is currently inactive' };
  }
  if (coupon.validUntil && new Date(coupon.validUntil) <= new Date()) {
    return { valid: false, message: 'This promo code has expired' };
  }
  if (coupon.maxUses > 0 && (coupon.usedCount || 0) >= coupon.maxUses) {
    return { valid: false, message: 'This promo code has reached its maximum usage limit' };
  }
  const allowed = Array.isArray(coupon.applicablePlans) ? coupon.applicablePlans.map((s) => String(s).toLowerCase()) : ['all'];
  if (!allowed.includes('all') && !allowed.includes(String(planSlug).toLowerCase())) {
    return { valid: false, message: `Promo code "${coupon.code}" does not apply to the ${planSlug.toUpperCase()} plan` };
  }
  if (coupon.minOrderAmount > 0 && originalAmount < coupon.minOrderAmount) {
    return { valid: false, message: `Minimum order value ₹${coupon.minOrderAmount} required for this code` };
  }

  let discountAmount = 0;
  if (coupon.discountType === 'flat') {
    discountAmount = Number(coupon.discountValue) || 0;
  } else {
    discountAmount = Math.round((originalAmount * Math.min(100, Number(coupon.discountValue) || 0)) / 100);
    if (coupon.maxDiscountAmount > 0) {
      discountAmount = Math.min(discountAmount, Number(coupon.maxDiscountAmount));
    }
  }

  // Ensure minimum Rs. 1 payable for Razorpay order
  discountAmount = Math.max(0, Math.min(discountAmount, Math.max(0, originalAmount - 1)));
  const finalAmount = Math.max(1, Number((originalAmount - discountAmount).toFixed(2)));

  return {
    valid: true,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    originalAmount,
    discountAmount,
    finalAmount,
  };
};

exports.computeCouponDiscount = computeCouponDiscount;

exports.validateCoupon = async (req, res) => {
  try {
    const cleanCode = String(req.body?.couponCode || '').trim().toUpperCase();
    const planSlug = String(req.body?.planSlug || 'pro').trim().toLowerCase();
    const billingCycle = req.body?.billingCycle === 'yearly' ? 'yearly' : 'monthly';

    if (!cleanCode) {
      return res.status(400).json({ success: false, message: 'Please enter a promo code' });
    }

    const plan = await SubscriptionPlan.findOne({ slug: planSlug, isActive: true });
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Selected plan not found' });
    }

    const originalAmount = billingCycle === 'yearly' ? Number(plan.priceYearly) : Number(plan.priceMonthly);
    const coupon = await Coupon.findOne({ code: cleanCode }).lean();
    const evaluation = computeCouponDiscount({ coupon, planSlug: plan.slug, originalAmount });
    if (!evaluation.valid) {
      return res.status(400).json({ success: false, message: evaluation.message });
    }

    res.json({
      success: true,
      message: `Promo code "${cleanCode}" applied — you save ₹${evaluation.discountAmount.toLocaleString('en-IN')}!`,
      data: evaluation,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to validate promo code' });
  }
};

exports.createPaymentOrder = async (req, res) => {
  try {
    const { planSlug, billingCycle = 'monthly', couponCode = '' } = req.body;
    if (!planSlug || !['monthly', 'yearly'].includes(billingCycle)) {
      return res.status(400).json({ success: false, message: 'A plan and valid billing cycle are required' });
    }

    const plan = await SubscriptionPlan.findOne({ slug: planSlug, isActive: true });
    if (!plan) {
      return res.status(404).json({ success: false, message: 'Selected plan not found' });
    }

    const company = await getOrCreateCompanyForUser(req.user);
    const originalAmount = billingCycle === 'yearly' ? plan.priceYearly : plan.priceMonthly;
    if (!Number.isFinite(originalAmount) || originalAmount <= 0 || plan.currency !== 'INR') {
      return res.status(400).json({ success: false, message: 'The selected plan has an invalid or unsupported price' });
    }

    let finalAmount = originalAmount;
    let discountAmount = 0;
    let appliedCouponCode = '';

    const cleanCode = String(couponCode || '').trim().toUpperCase();
    if (cleanCode) {
      const coupon = await Coupon.findOne({ code: cleanCode }).lean();
      const evaluation = computeCouponDiscount({ coupon, planSlug: plan.slug, originalAmount });
      if (!evaluation.valid) {
        return res.status(400).json({ success: false, message: evaluation.message });
      }
      finalAmount = evaluation.finalAmount;
      discountAmount = evaluation.discountAmount;
      appliedCouponCode = evaluation.code;
    }

    const receipt = `sub_${new mongoose.Types.ObjectId().toString()}`;
    const order = await requestRazorpay('/orders', {
      method: 'POST',
      body: {
        amount: Math.round(finalAmount * 100),
        currency: plan.currency,
        receipt,
        notes: {
          companyId: company._id.toString(),
          planSlug: plan.slug,
          billingCycle,
          ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
        },
      },
    });

    if (!order?.id || order.amount !== Math.round(finalAmount * 100) || order.currency !== plan.currency) {
      return res.status(502).json({ success: false, message: 'Payment provider returned an invalid order' });
    }

    await SubscriptionPayment.create({
      company: company._id,
      user: req.user._id,
      plan: plan._id,
      planSlug: plan.slug,
      billingCycle,
      originalAmountPaise: Math.round(originalAmount * 100),
      discountAmountPaise: Math.round(discountAmount * 100),
      couponCode: appliedCouponCode,
      amountPaise: order.amount,
      currency: order.currency,
      orderId: order.id,
    });
    const { keyId } = getRazorpayCredentials();
    res.json({
      success: true,
      data: {
        keyId,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        planName: plan.name,
        couponCode: appliedCouponCode,
        discountAmount,
      },
    });
  } catch (error) {
    console.error('Error creating subscription payment order:', error.message);
    res.status(error.statusCode || 502).json({
      success: false,
      message: error.statusCode === 503 ? error.message : 'Failed to create a secure payment order',
    });
  }
};

exports.verifySubscriptionPayment = async (req, res) => {
  try {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ success: false, message: 'Payment verification details are incomplete' });
    }

    const company = await getOrCreateCompanyForUser(req.user);
    const payment = await SubscriptionPayment.findOne({ orderId, company: company._id });
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Subscription payment order was not found' });
    }

    const { keySecret } = getRazorpayCredentials();
    const validSignature = verifyHmacSignature(
      `${orderId}|${paymentId}`,
      signature,
      keySecret
    );
    if (!validSignature) {
      return res.status(400).json({ success: false, message: 'Payment signature is invalid' });
    }

    const gatewayPayment = await requestRazorpay(`/payments/${encodeURIComponent(paymentId)}`);
    if (
      gatewayPayment.order_id !== orderId ||
      gatewayPayment.status !== 'captured' ||
      gatewayPayment.amount !== payment.amountPaise ||
      gatewayPayment.currency !== payment.currency
    ) {
      return res.status(400).json({ success: false, message: 'Payment is not captured or does not match this order' });
    }

    const result = await activateSubscriptionForPayment({
      orderId,
      paymentId,
      amountPaise: gatewayPayment.amount,
      currency: gatewayPayment.currency,
    });
    res.status(result.status === 'processing' ? 202 : 200).json({
      success: true,
      message: result.status === 'paid' ? 'Payment verified and subscription activated' : 'Payment verification is still processing',
      data: { status: result.status },
    });
  } catch (error) {
    console.error('Error verifying subscription payment:', error.message);
    res.status(error.statusCode || 502).json({
      success: false,
      message: error.statusCode === 503 ? error.message : 'Failed to verify subscription payment',
    });
  }
};

exports.handleRazorpayWebhook = async (req, res) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!webhookSecret) {
    return res.status(503).json({ success: false, message: 'Razorpay webhook is not configured on the server' });
  }
  if (!Buffer.isBuffer(req.rawBody)) {
    return res.status(400).json({ success: false, message: 'Raw webhook body is required for signature verification' });
  }

  const signature = req.get('x-razorpay-signature');
  if (!verifyHmacSignature(req.rawBody, signature, webhookSecret)) {
    return res.status(400).json({ success: false, message: 'Webhook signature is invalid' });
  }

  try {
    const event = JSON.parse(req.rawBody.toString('utf8'));
    if (!['payment.captured', 'order.paid'].includes(event.event)) {
      return res.status(200).json({ success: true, received: true });
    }

    const gatewayPayment = event.payload?.payment?.entity;
    if (!gatewayPayment?.id || !gatewayPayment?.order_id || gatewayPayment.status !== 'captured') {
      return res.status(400).json({ success: false, message: 'Captured payment details are missing' });
    }

    const result = await activateSubscriptionForPayment({
      orderId: gatewayPayment.order_id,
      paymentId: gatewayPayment.id,
      amountPaise: gatewayPayment.amount,
      currency: gatewayPayment.currency,
    });
    if (result.status === 'processing') {
      return res.status(503).json({ success: false, message: 'Payment activation is still processing' });
    }
    return res.status(200).json({ success: true, received: true });
  } catch (error) {
    console.error('Razorpay subscription webhook processing failed:', error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Webhook processing failed',
    });
  }
};

// Plan changes must be backed by a verified Razorpay payment.
exports.changePlan = async (_req, res) => res.status(410).json({
  success: false,
  message: 'Direct plan activation is disabled. Create and verify a Razorpay payment to activate a paid plan.',
});

// SuperAdmin: List all tenant companies
exports.getAllTenants = async (req, res) => {
  try {
    const companies = await Company.find()
      .populate('owner', 'name email phone')
      .populate('subscription.plan')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: companies });
  } catch (error) {
    console.error('Error fetching tenants:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch tenant companies' });
  }
};

// SuperAdmin: Update tenant company subscription
exports.updateTenantSubscription = async (req, res) => {
  try {
    const { id } = req.params;
    const { planSlug, status, extendDays, expiryDate, allowedSuites } = req.body;

    const company = await Company.findById(id).populate('subscription.plan');
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    let plan = company.subscription?.plan;
    if (planSlug) {
      plan = await SubscriptionPlan.findOne({ slug: planSlug });
      if (!plan) {
        return res.status(404).json({ success: false, message: 'Selected subscription plan was not found' });
      }
      company.subscription.plan = plan._id;
      company.subscription.planSlug = plan.slug;
    }

    if (status) {
      if (!['trial', 'active', 'past_due', 'canceled', 'expired'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid subscription status' });
      }
      company.subscription.status = status;
    }

    if (allowedSuites !== undefined) {
      if (!Array.isArray(allowedSuites) || !plan) {
        return res.status(400).json({ success: false, message: 'A valid plan and industry suite list are required' });
      }
      let selectedSuites = [...new Set(allowedSuites.map((suite) => String(suite || '').toLowerCase().trim()).filter(Boolean))];
      const maxSuites = Number(plan.maxSuites) || 1;
      if (selectedSuites.includes('all') && maxSuites < 11) {
        selectedSuites = company.industry && company.industry !== 'general' ? [company.industry] : [];
      }
      const planSuites = Array.isArray(plan.allowedSuites) ? plan.allowedSuites : [];
      if (
        selectedSuites.some((suite) => !INDUSTRY_SUITE_IDS.includes(suite)) ||
        selectedSuites.length > maxSuites ||
        selectedSuites.some((suite) => !planSuites.includes('all') && !planSuites.includes(suite))
      ) {
        return res.status(400).json({
          success: false,
          message: `The selected plan allows up to ${maxSuites} industry suite(s)`,
        });
      }
      company.subscription.allowedSuites = selectedSuites;
      if (selectedSuites.length === 0 && INDUSTRY_SUITE_IDS.includes(String(company.industry || '').toLowerCase().trim())) {
        company.industry = 'general';
      } else if (selectedSuites.length > 0 && !selectedSuites.includes(String(company.industry || '').toLowerCase().trim())) {
        company.industry = selectedSuites[0];
      }
    }

    if (extendDays !== undefined && extendDays !== '') {
      const days = Number(extendDays);
      if (!Number.isFinite(days) || days <= 0 || days > 3650) {
        return res.status(400).json({ success: false, message: 'Extension must be between 1 and 3650 days' });
      }
      const existingEndMs = company.subscription.currentPeriodEnd
        ? new Date(company.subscription.currentPeriodEnd).getTime()
        : 0;
      const baseMs = Math.max(Date.now(), Number.isFinite(existingEndMs) ? existingEndMs : 0);
      company.subscription.currentPeriodEnd = new Date(baseMs + days * 24 * 60 * 60 * 1000);
    } else if (expiryDate) {
      const normalizedRaw = /^\d{4}-\d{2}-\d{2}$/.test(String(expiryDate).trim())
        ? `${String(expiryDate).trim()}T23:59:59.999Z`
        : expiryDate;
      const parsedExpiry = new Date(normalizedRaw);
      if (Number.isNaN(parsedExpiry.getTime())) {
        return res.status(400).json({ success: false, message: 'Expiry date is invalid' });
      }
      company.subscription.currentPeriodEnd = parsedExpiry;
    }

    await company.save();

    res.json({
      success: true,
      message: 'Tenant subscription updated successfully',
      data: company,
    });
  } catch (error) {
    console.error('Error updating tenant subscription:', error);
    res.status(500).json({ success: false, message: 'Failed to update tenant subscription' });
  }
};

// SuperAdmin: Onboard a new business client (Company + Admin User + Subscription)
exports.createTenantCompany = async (req, res) => {
  try {
    const {
      companyName,
      ownerName,
      ownerEmail,
      ownerPhone,
      password,
      industry = 'general',
      planSlug = 'pro',
      billingCycle = 'yearly',
      durationMonths = 12,
    } = req.body;

    if (!companyName || !ownerName || !ownerEmail) {
      return res.status(400).json({
        success: false,
        message: 'Company name, owner name, and owner email are required',
      });
    }

    const emailNorm = ownerEmail.toLowerCase().trim();

    // Check if user already exists
    const existingUser = await User.findOne({ email: emailNorm });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: `An account with email "${emailNorm}" already exists`,
      });
    }

    await ensureDefaultPlans();
    const plan = (await SubscriptionPlan.findOne({ slug: planSlug })) || (await SubscriptionPlan.findOne());

    const plainPassword = password && password.trim().length >= 6 ? password.trim() : 'Welcome@2026';

    // 1. Create the Admin User for this business
    const user = await User.create({
      name: ownerName.trim(),
      email: emailNorm,
      password: plainPassword,
      role: 'admin',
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
      },
    });

    // 2. Create the Company / Tenant
    const now = new Date();
    const months = Number(durationMonths) || 12;
    const periodEnd = new Date(now.getTime() + months * 30 * 24 * 60 * 60 * 1000);

    const normalizedIndustry = INDUSTRY_SUITE_IDS.includes(String(industry || '').toLowerCase().trim())
      ? String(industry).toLowerCase().trim()
      : 'general';
    const initialAllowedSuites = normalizedIndustry === 'general' ? [] : [normalizedIndustry];

    const company = await Company.create({
      name: companyName.trim(),
      email: emailNorm,
      phone: ownerPhone ? ownerPhone.trim() : '',
      industry: normalizedIndustry,
      owner: user._id,
      upiId: 'merchant@upi',
      upiName: companyName.trim(),
      subscription: {
        plan: plan?._id,
        planSlug: plan?.slug || planSlug,
        status: 'active',
        billingCycle: billingCycle,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
        allowedSuites: initialAllowedSuites,
      },
    });

    // Link user to company
    user.company = company._id;
    await user.save();

    res.status(201).json({
      success: true,
      message: 'Business account successfully created!',
      data: {
        company,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
        },
        credentials: {
          loginUrl: `${req.protocol}://${req.get('host')}/login`,
          email: user.email,
          password: plainPassword,
          companyName: company.name,
          industry: company.industry,
        },
      },
    });
  } catch (error) {
    console.error('Error creating tenant company:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create business account' });
  }
};

// SuperAdmin: Get full 360-degree overview and metrics of a single tenant
exports.getTenantDetails = async (req, res) => {
  try {
    const { id } = req.params;
    const company = await Company.findById(id)
      .populate('owner', 'name email phone role createdAt lastLogin')
      .populate('subscription.plan');

    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    const { userIds } = await getTenantUserAndEmployeeIds(company._id);
    const compObjId = company._id;

    // Core Metrics
    const employeesCount = await Employee.countDocuments({
      $or: [{ company: compObjId }, { user: { $in: userIds } }],
      deletedAt: null,
    });

    const Lead = require('../models/Lead');
    const leadsCount = await Lead.countDocuments({
      isDeleted: { $ne: true },
      $or: [{ tenantCompany: compObjId }, { createdBy: { $in: userIds } }],
    });

    const Deal = require('../models/Deal');
    const deals = await Deal.find({
      isDeleted: { $ne: true },
      $or: [{ tenantCompany: compObjId }, { createdBy: { $in: userIds } }],
    }).select('value stage status');
    const dealsCount = deals.length;
    const totalDealValue = deals.reduce((sum, d) => sum + (d.value || 0), 0);
    const wonDealsCount = deals.filter(d => d.stage === 'closed-won' || d.status === 'won').length;

    const Invoice = require('../models/Invoice');
    const invoices = await Invoice.find({
      $or: [{ company: compObjId }, { createdBy: { $in: userIds } }],
    }).select('total status');
    const invoicesCount = invoices.length;
    const totalRevenue = invoices
      .filter(inv => inv.status === 'paid')
      .reduce((sum, inv) => sum + (inv.total || 0), 0);
    const pendingInvoicesCount = invoices.filter(inv => inv.status === 'sent' || inv.status === 'pending').length;

    // Industry Specific Metrics
    let industryMetrics = {};
    const ind = company.industry || 'general';

    if (ind === 'real-estate') {
      const Property = require('../models/RealEstateProperty');
      const SiteVisit = require('../models/RealEstateSiteVisit');
      const Booking = require('../models/RealEstateBooking');
      industryMetrics = {
        propertiesCount: await Property.countDocuments({ company: compObjId }),
        siteVisitsCount: await SiteVisit.countDocuments({ company: compObjId }),
        bookingsCount: await Booking.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'institute') {
      const Student = require('../models/Student');
      const Course = require('../models/Course');
      const Batch = require('../models/Batch');
      industryMetrics = {
        studentsCount: await Student.countDocuments({ company: compObjId }),
        coursesCount: await Course.countDocuments({ company: compObjId }),
        batchesCount: await Batch.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'healthcare') {
      const Patient = require('../models/HealthcarePatient');
      const Appointment = require('../models/HealthcareAppointment');
      industryMetrics = {
        patientsCount: await Patient.countDocuments({ company: compObjId }),
        appointmentsCount: await Appointment.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'gym') {
      const Member = require('../models/GymMember');
      const Trainer = require('../models/GymTrainer');
      industryMetrics = {
        membersCount: await Member.countDocuments({ company: compObjId }),
        trainersCount: await Trainer.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'restaurant') {
      const Menu = require('../models/RestaurantMenuItem');
      const Order = require('../models/RestaurantOrder');
      industryMetrics = {
        menuItemsCount: await Menu.countDocuments({ company: compObjId }),
        ordersCount: await Order.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'construction') {
      const Project = require('../models/ConstructionProject');
      industryMetrics = {
        projectsCount: await Project.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'automotive') {
      const Vehicle = require('../models/AutomotiveVehicle');
      const Job = require('../models/AutomotiveServiceJob');
      industryMetrics = {
        vehiclesCount: await Vehicle.countDocuments({ company: compObjId }),
        jobsCount: await Job.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'travel') {
      const Pkg = require('../models/TravelPackage');
      const Booking = require('../models/TravelBooking');
      industryMetrics = {
        packagesCount: await Pkg.countDocuments({ company: compObjId }),
        bookingsCount: await Booking.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'manufacturing') {
      const Prod = require('../models/ManufacturingProduct');
      const Ord = require('../models/ManufacturingOrder');
      industryMetrics = {
        productsCount: await Prod.countDocuments({ company: compObjId }),
        ordersCount: await Ord.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'salon') {
      const Serv = require('../models/SalonService');
      const Appt = require('../models/SalonAppointment');
      industryMetrics = {
        servicesCount: await Serv.countDocuments({ company: compObjId }),
        appointmentsCount: await Appt.countDocuments({ company: compObjId }),
      };
    } else if (ind === 'retail') {
      const Prod = require('../models/RetailProduct');
      const Ord = require('../models/RetailOrder');
      industryMetrics = {
        productsCount: await Prod.countDocuments({ company: compObjId }),
        ordersCount: await Ord.countDocuments({ company: compObjId }),
      };
    }

    const now = Date.now();
    const periodEnd = company.subscription?.currentPeriodEnd ? new Date(company.subscription.currentPeriodEnd).getTime() : now;
    const daysRemaining = Math.max(0, Math.ceil((periodEnd - now) / (1000 * 60 * 60 * 24)));

    const usersList = await User.find({ company: compObjId })
      .select('name email role isActive createdAt')
      .lean();

    res.json({
      success: true,
      data: {
        company,
        owner: company.owner,
        daysRemaining,
        metrics: {
          employeesCount,
          leadsCount,
          dealsCount,
          totalDealValue,
          wonDealsCount,
          invoicesCount,
          totalRevenue,
          pendingInvoicesCount,
          ...industryMetrics,
        },
        users: usersList,
      },
    });
  } catch (error) {
    console.error('Error fetching tenant details:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch tenant details' });
  }
};

// SuperAdmin: Impersonate (Login As) Tenant Owner
exports.impersonateTenant = async (req, res) => {
  try {
    const { id } = req.params;
    const company = await Company.findById(id)
      .populate('owner')
      .populate('subscription.plan');
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    let ownerUser = company.owner;
    if (!ownerUser) {
      ownerUser = await User.findOne({ company: company._id, role: 'admin', isActive: true });
    }

    if (!ownerUser) {
      return res.status(404).json({ success: false, message: 'Active owner/admin user account not found for this company' });
    }
    if (ownerUser.isActive === false) {
      return res.status(403).json({ success: false, message: `Owner account (${ownerUser.email}) is deactivated and cannot be impersonated.` });
    }

    const logActivity = require('../utils/activityLogger');
    await logActivity(req.user._id, 'impersonate_tenant', 'subscription', 'Company', company._id, {
      companyName: company.name,
      targetUser: ownerUser.email,
    }, req.ip).catch(() => {});

    const generateToken = require('../utils/generateToken');
    const token = generateToken(ownerUser._id);
    const Session = require('../models/Session');
    const session = await Session.create({
      user: ownerUser._id,
      token,
      ipAddress: req.ip || '',
      userAgent: req.get('user-agent') || 'Impersonation-Session',
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000), // 2 hours
    });

    const Role = require('../models/Role');
    const role = await Role.findOne({ slug: ownerUser.role }).lean();

    const userData = {
      _id: ownerUser._id,
      name: ownerUser.name,
      email: ownerUser.email,
      role: role || { slug: ownerUser.role, name: ownerUser.role, modules: [] },
      department: ownerUser.department,
      avatar: ownerUser.avatar,
      isActive: ownerUser.isActive,
      modulesAccess: ownerUser.modulesAccess || {},
      company: company,
      isImpersonated: true,
      impersonatedBy: req.user?.email || 'Super Admin',
    };

    res.json({
      success: true,
      message: `Impersonating ${company.name} as ${ownerUser.name}`,
      token,
      sessionId: session._id,
      data: userData,
    });
  } catch (error) {
    console.error('Error in impersonation:', error);
    res.status(500).json({ success: false, message: 'Failed to impersonate tenant' });
  }
};

// SuperAdmin: Reset Tenant Password
exports.resetTenantPassword = async (req, res) => {
  try {
    const { id } = req.params;
    const { newPassword } = req.body;

    const company = await Company.findById(id).populate('owner');
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    let user = company.owner;
    if (!user) {
      user = await User.findOne({ company: company._id, role: 'admin' });
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'Admin user not found' });
    }

    const pwd = newPassword || 'Welcome@2026';
    user.password = pwd;
    await user.save();

    res.json({
      success: true,
      message: `Password for ${user.email} successfully updated to: ${pwd}`,
      credentials: {
        email: user.email,
        password: pwd,
      },
    });
  } catch (error) {
    console.error('Error resetting tenant password:', error);
    res.status(500).json({ success: false, message: 'Failed to reset password' });
  }
};

// SuperAdmin: Update Tenant Company Profile & Quotas
exports.updateTenantCompanyProfile = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, phone, industry, upiId, upiName, gstin, planSlug, status, expiryDate } = req.body;

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company not found' });
    }

    if (name) company.name = name;
    if (email) company.email = email;
    if (phone) company.phone = phone;
    if (industry) company.industry = industry;
    if (upiId !== undefined) company.upiId = upiId;
    if (upiName !== undefined) company.upiName = upiName;
    if (gstin !== undefined) company.gstin = gstin;

    if (planSlug) {
      company.subscription.planSlug = planSlug;
      const plan = await SubscriptionPlan.findOne({ slug: planSlug });
      if (plan) company.subscription.plan = plan._id;
    }

    if (status) {
      company.subscription.status = status;
    }

    if (expiryDate) {
      const normalizedRaw = /^\d{4}-\d{2}-\d{2}$/.test(String(expiryDate).trim())
        ? `${String(expiryDate).trim()}T23:59:59.999Z`
        : expiryDate;
      const parsedExpiry = new Date(normalizedRaw);
      if (!Number.isNaN(parsedExpiry.getTime())) {
        company.subscription.currentPeriodEnd = parsedExpiry;
      }
    }

    await company.save();

    res.json({
      success: true,
      message: 'Business profile updated successfully',
      data: company,
    });
  } catch (error) {
    console.error('Error updating tenant profile:', error);
    res.status(500).json({ success: false, message: 'Failed to update company profile' });
  }
};

// Tenant Admin: Guided Workspace Onboarding Checklist progress computed from real DB records
exports.getOnboardingStatus = async (req, res) => {
  try {
    const PipelineStage = require('../models/PipelineStage');
    const company = await getOrCreateCompanyForUser(req.user);
    const { userIds, employeeIds } = await getTenantUserAndEmployeeIds(company._id);

    const [employeeCount, leadCount, stageCount] = await Promise.all([
      Employee.countDocuments({
        status: { $ne: 'terminated' },
        $or: [{ company: company._id }, { user: { $in: userIds } }],
      }),
      Lead.countDocuments({
        isDeleted: { $ne: true },
        $or: [
          { tenantCompany: company._id },
          { createdBy: { $in: userIds } },
          ...(employeeIds.length || userIds.length ? [{ assignedTo: { $in: [...employeeIds, ...userIds] } }] : []),
        ],
      }),
      PipelineStage.countDocuments({ company: company._id, isActive: true }),
    ]);

    const steps = [
      {
        id: 'branding',
        title: 'Customize Company Brand & Tax Details',
        description: 'Upload your logo, GSTIN, or merchant UPI ID for invoices and quotations.',
        done: Boolean(company.branding?.logo || company.gstin || (company.upiId && company.upiId !== 'merchant@upi')),
        path: '/settings/branding',
      },
      {
        id: 'team',
        title: 'Add or Invite Your Team Members',
        description: 'Create employee accounts or invite sales/HR staff to collaborate.',
        done: employeeCount > 1,
        path: '/hrm/employees',
      },
      {
        id: 'pipeline',
        title: 'Verify Your Sales Pipeline Stages',
        description: 'Review or customize deal stages matching your sales workflow.',
        done: stageCount > 0,
        path: '/sales/pipeline',
      },
      {
        id: 'leads',
        title: 'Add or Import Your First Lead',
        description: 'Add a lead manually, import via CSV/Notes, or connect public forms.',
        done: leadCount > 0,
        path: '/sales/leads',
      },
      {
        id: 'subscription',
        title: 'Activate Paid Plan for Uninterrupted Access',
        description: 'Upgrade before trial expiry to lock in your seats, suites, and storage quota.',
        done: company.subscription?.status === 'active',
        path: '/subscription',
      },
    ];

    const completedCount = steps.filter((s) => s.done).length;
    res.json({
      success: true,
      data: {
        dismissed: Boolean(company.onboardingChecklistDismissed),
        completedCount,
        totalSteps: steps.length,
        percentage: Math.round((completedCount / steps.length) * 100),
        steps,
      },
    });
  } catch (error) {
    console.error('Error computing onboarding status:', error);
    res.status(500).json({ success: false, message: 'Failed to load workspace setup checklist' });
  }
};

exports.dismissOnboarding = async (req, res) => {
  try {
    const company = await getOrCreateCompanyForUser(req.user);
    company.onboardingChecklistDismissed = req.body?.dismissed !== undefined ? Boolean(req.body.dismissed) : true;
    await company.save();
    res.json({
      success: true,
      data: { dismissed: company.onboardingChecklistDismissed },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update checklist preference' });
  }
};

// Tenant or SuperAdmin: Payment & Billing History
exports.getSubscriptionPayments = async (req, res) => {
  try {
    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    const isSuper = roleSlug === 'super_admin';
    const filter = {};

    if (!isSuper || req.query.mine === 'true') {
      const company = await getOrCreateCompanyForUser(req.user);
      filter.company = company._id;
    } else if (req.query.companyId && mongoose.isValidObjectId(req.query.companyId)) {
      filter.company = req.query.companyId;
    }

    if (req.query.status) {
      filter.status = String(req.query.status).trim();
    }

    const payments = await SubscriptionPayment.find(filter)
      .populate('company', 'name email gstin')
      .populate('plan', 'name slug')
      .populate('user', 'name email')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const normalized = payments.map((p) => ({
      ...p,
      invoiceNumber: `INV-${String(p._id).slice(-8).toUpperCase()}`,
      amount: Number(((p.amountPaise || 0) / 100).toFixed(2)),
    }));

    res.json({ success: true, data: normalized });
  } catch (error) {
    console.error('Error loading subscription payments:', error);
    res.status(500).json({ success: false, message: 'Failed to load billing history' });
  }
};

// Downloadable GST Tax Invoice / Payment Receipt PDF for SaaS Subscription
exports.downloadSubscriptionInvoicePdf = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid payment record id' });
    }

    const payment = await SubscriptionPayment.findById(id)
      .populate('company')
      .populate('plan')
      .populate('user', 'name email');
    if (!payment) {
      return res.status(404).json({ success: false, message: 'Subscription payment not found' });
    }

    const roleSlug = typeof req.user?.role === 'object' ? req.user.role?.slug : req.user?.role;
    if (roleSlug !== 'super_admin') {
      const myCompany = await getOrCreateCompanyForUser(req.user);
      if (String(payment.company?._id || payment.company) !== String(myCompany._id)) {
        return res.status(403).json({ success: false, message: 'Not authorized to access this invoice' });
      }
    }

    const PDFDocument = require('pdfkit');
    const invoiceNo = `INV-${String(payment._id).slice(-8).toUpperCase()}`;
    const totalAmount = (payment.amountPaise || 0) / 100;
    const taxableValue = Number((totalAmount / 1.18).toFixed(2));
    const gstTotal = Number((totalAmount - taxableValue).toFixed(2));
    const cgst = Number((gstTotal / 2).toFixed(2));
    const sgst = Number((gstTotal - cgst).toFixed(2));

    const platformName = process.env.PLATFORM_COMPANY_NAME || 'Radhix Technologies CRM SaaS';
    const platformGstin = process.env.PLATFORM_GSTIN || 'Not Configured';
    const platformEmail = process.env.PLATFORM_SUPPORT_EMAIL || process.env.EMAIL_USER || 'support@radhix.com';

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Subscription-Invoice-${invoiceNo}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', margin: 46 });
    doc.pipe(res);

    doc.rect(0, 0, doc.page.width, 94).fill('#312e81');
    doc.fillColor('#ffffff').fontSize(20).font('Helvetica-Bold').text('TAX INVOICE / SUBSCRIPTION RECEIPT', 46, 28);
    doc.fontSize(10).font('Helvetica').fillColor('#c7d2fe').text(`${platformName}  |  ${platformEmail}`, 46, 56);

    doc.fillColor('#0f172a').fontSize(11).font('Helvetica-Bold').text(`Invoice #: ${invoiceNo}`, 46, 114);
    doc.font('Helvetica').fontSize(10).fillColor('#475569');
    doc.text(`Date: ${new Date(payment.paidAt || payment.createdAt).toLocaleDateString('en-IN')}`, 46, 132);
    doc.text(`Payment Status: ${String(payment.status || 'created').toUpperCase()}`, 46, 148);
    doc.text(`Order ID: ${payment.orderId}`, 46, 164);
    if (payment.paymentId) {
      doc.text(`Transaction / Payment ID: ${payment.paymentId}`, 46, 180);
    }

    doc.font('Helvetica-Bold').fontSize(11).fillColor('#0f172a').text('Billed To:', 330, 114);
    doc.font('Helvetica').fontSize(10).fillColor('#334155');
    doc.text(payment.company?.name || 'Customer Workspace', 330, 132);
    doc.text(payment.company?.email || payment.user?.email || '', 330, 148);
    if (payment.company?.gstin) {
      doc.text(`GSTIN: ${payment.company.gstin}`, 330, 164);
    }
    doc.text(`Supplier GSTIN: ${platformGstin}`, 330, 180);

    // Summary Table Header
    const tableTop = 225;
    doc.rect(46, tableTop, 503, 26).fill('#f1f5f9');
    doc.fillColor('#1e293b').font('Helvetica-Bold').fontSize(10);
    doc.text('Description (SAC 998314)', 56, tableTop + 8);
    doc.text('Cycle', 285, tableTop + 8);
    doc.text('Taxable', 365, tableTop + 8, { width: 70, align: 'right' });
    doc.text('GST (18%)', 440, tableTop + 8, { width: 55, align: 'right' });
    doc.text('Total', 498, tableTop + 8, { width: 45, align: 'right' });

    const rowTop = tableTop + 34;
    doc.fillColor('#0f172a').font('Helvetica').fontSize(10);
    doc.text(`${payment.plan?.name || payment.planSlug.toUpperCase()} SaaS Subscription`, 56, rowTop, { width: 220 });
    doc.text(payment.billingCycle === 'yearly' ? 'Annual' : 'Monthly', 285, rowTop);
    doc.text(`Rs. ${taxableValue.toFixed(2)}`, 365, rowTop, { width: 70, align: 'right' });
    doc.text(`Rs. ${gstTotal.toFixed(2)}`, 440, rowTop, { width: 55, align: 'right' });
    doc.text(`Rs. ${totalAmount.toFixed(2)}`, 498, rowTop, { width: 45, align: 'right' });

    doc.moveTo(46, rowTop + 32).lineTo(549, rowTop + 32).strokeColor('#cbd5e1').stroke();

    const summaryTop = rowTop + 48;
    doc.fontSize(10).fillColor('#475569');
    if (payment.discountAmountPaise > 0) {
      const discountRupees = (payment.discountAmountPaise / 100).toFixed(2);
      doc.text(`Promo Discount (${payment.couponCode || 'COUPON'}):`, 310, summaryTop - 18);
      doc.text(`- ${payment.currency} ${discountRupees}`, 460, summaryTop - 18, { width: 85, align: 'right' });
    }
    doc.text(`Taxable Value:`, 350, summaryTop);
    doc.text(`${payment.currency} ${taxableValue.toFixed(2)}`, 460, summaryTop, { width: 85, align: 'right' });
    doc.text(`CGST (9%):`, 350, summaryTop + 18);
    doc.text(`${payment.currency} ${cgst.toFixed(2)}`, 460, summaryTop + 18, { width: 85, align: 'right' });
    doc.text(`SGST (9%):`, 350, summaryTop + 36);
    doc.text(`${payment.currency} ${sgst.toFixed(2)}`, 460, summaryTop + 36, { width: 85, align: 'right' });

    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a');
    doc.text(`Total Paid:`, 350, summaryTop + 60);
    doc.text(`${payment.currency} ${totalAmount.toFixed(2)}`, 460, summaryTop + 60, { width: 85, align: 'right' });

    doc.font('Helvetica').fontSize(9).fillColor('#64748b');
    doc.text(
      'This is a computer-generated subscription payment receipt & tax invoice. Thank you for choosing Radhix CRM.',
      46,
      summaryTop + 120,
      { width: 503, align: 'center' }
    );

    doc.end();
  } catch (error) {
    console.error('Error generating subscription invoice PDF:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Failed to generate subscription invoice PDF' });
    }
  }
};

// SuperAdmin: Real SaaS Platform MRR, Revenue & Tenant Health Analytics
exports.getSaasAnalytics = async (req, res) => {
  try {
    const [companies, dbPlans, paidPayments] = await Promise.all([
      Company.find().select('name subscription createdAt').lean(),
      SubscriptionPlan.find().lean(),
      SubscriptionPayment.find({ status: 'paid' }).select('amountPaise billingCycle paidAt createdAt').lean(),
    ]);

    const plans = dbPlans.length > 0 ? dbPlans : DEFAULT_PLANS;

    const planBySlug = new Map(plans.map((p) => [p.slug, p]));
    const now = new Date();
    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    let activePaidCount = 0;
    let trialCount = 0;
    let expiringSoonCount = 0;
    let expiredOrSuspendedCount = 0;
    let estimatedMRR = 0;

    companies.forEach((c) => {
      const sub = c.subscription || {};
      const status = String(sub.status || 'trial').toLowerCase();
      const rawEnd = status === 'trial' ? sub.trialEndsAt || sub.currentPeriodEnd : sub.currentPeriodEnd;
      const endDate = rawEnd ? new Date(rawEnd) : null;
      const isValidEnd = endDate && !Number.isNaN(endDate.getTime());
      const msLeft = isValidEnd ? endDate.getTime() - now.getTime() : 0;

      if (!['trial', 'active'].includes(status) || !isValidEnd || msLeft <= 0) {
        expiredOrSuspendedCount += 1;
        return;
      }

      if (msLeft <= fiveDaysMs) {
        expiringSoonCount += 1;
      }

      if (status === 'trial') {
        trialCount += 1;
      } else if (status === 'active') {
        activePaidCount += 1;
        const plan = planBySlug.get(sub.planSlug) || plans[0];
        if (plan) {
          estimatedMRR += sub.billingCycle === 'yearly'
            ? Number(plan.priceYearly || 0) / 12
            : Number(plan.priceMonthly || 0);
        }
      }
    });

    const totalCollectedRevenue = paidPayments.reduce((sum, p) => sum + (p.amountPaise || 0) / 100, 0);
    const currentMonthRevenue = paidPayments
      .filter((p) => new Date(p.paidAt || p.createdAt) >= monthStart)
      .reduce((sum, p) => sum + (p.amountPaise || 0) / 100, 0);

    res.json({
      success: true,
      data: {
        totalTenants: companies.length,
        activePaidCount,
        trialCount,
        expiringSoonCount,
        expiredOrSuspendedCount,
        estimatedMRR: Math.round(estimatedMRR),
        estimatedARR: Math.round(estimatedMRR * 12),
        totalCollectedRevenue: Number(totalCollectedRevenue.toFixed(2)),
        currentMonthRevenue: Number(currentMonthRevenue.toFixed(2)),
        paidTransactionsCount: paidPayments.length,
      },
    });
  } catch (error) {
    console.error('Error computing SaaS analytics:', error);
    res.status(500).json({ success: false, message: 'Failed to load SaaS analytics' });
  }
};

// SuperAdmin: Manage all plans including inactive plans
exports.getManagePlans = async (req, res) => {
  try {
    await ensureDefaultPlans();
    const plans = await SubscriptionPlan.find().sort({ priceMonthly: 1 });
    res.json({ success: true, data: plans });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load plans catalog' });
  }
};

// SuperAdmin: Create or Update a SaaS Subscription Plan
exports.createOrUpdatePlan = async (req, res) => {
  try {
    const planId = req.params.id;
    const body = req.body || {};

    const name = String(body.name || '').trim();
    if (!name) {
      return res.status(400).json({ success: false, message: 'Plan name is required' });
    }

    const priceMonthly = Number(body.priceMonthly);
    const priceYearly = Number(body.priceYearly);
    if (!Number.isFinite(priceMonthly) || priceMonthly < 0 || !Number.isFinite(priceYearly) || priceYearly < 0) {
      return res.status(400).json({ success: false, message: 'Valid monthly and yearly prices are required' });
    }

    const featuresList = Array.isArray(body.features)
      ? body.features.map((f) => String(f).trim()).filter(Boolean)
      : typeof body.featuresText === 'string'
        ? body.featuresText.split('\n').map((f) => f.trim()).filter(Boolean)
        : undefined;

    const payload = {
      name,
      tagline: String(body.tagline || '').trim(),
      priceMonthly,
      priceYearly,
      currency: String(body.currency || 'INR').toUpperCase(),
      isPopular: Boolean(body.isPopular),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
      maxSuites: Math.min(11, Math.max(1, Number(body.maxSuites) || 1)),
      limits: {
        maxEmployees: Math.max(1, Number(body.limits?.maxEmployees ?? body.maxEmployees) || 5),
        maxLeads: Math.max(10, Number(body.limits?.maxLeads ?? body.maxLeads) || 1000),
        maxStorageGB: Math.max(1, Number(body.limits?.maxStorageGB ?? body.maxStorageGB) || 5),
        maxBranches: Math.max(1, Number(body.limits?.maxBranches ?? body.maxBranches) || 1),
      },
      isCustomized: true,
      ...(featuresList !== undefined ? { features: featuresList } : {}),
    };

    if (Array.isArray(body.allowedModules) && body.allowedModules.length > 0) {
      payload.allowedModules = body.allowedModules;
    }

    let plan;
    if (planId) {
      if (!mongoose.isValidObjectId(planId)) {
        return res.status(400).json({ success: false, message: 'Invalid plan id' });
      }
      plan = await SubscriptionPlan.findByIdAndUpdate(planId, { $set: payload }, { new: true, runValidators: true });
      if (!plan) {
        return res.status(404).json({ success: false, message: 'Subscription plan not found' });
      }
    } else {
      const rawSlug = String(body.slug || name)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-|-$/g, '');
      if (!rawSlug) {
        return res.status(400).json({ success: false, message: 'Valid plan slug is required' });
      }
      const exists = await SubscriptionPlan.exists({ slug: rawSlug });
      if (exists) {
        return res.status(409).json({ success: false, message: `Plan slug "${rawSlug}" already exists` });
      }
      plan = await SubscriptionPlan.create({
        ...payload,
        slug: rawSlug,
        allowedSuites: ['all'],
        allowedModules: payload.allowedModules || DEFAULT_PLANS[1].allowedModules,
        features: payload.features || ['Custom Workspace Plan'],
      });
    }

    res.status(planId ? 200 : 201).json({
      success: true,
      message: planId ? 'Subscription plan updated' : 'Subscription plan created',
      data: plan,
    });
  } catch (error) {
    console.error('Error saving subscription plan:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to save subscription plan' });
  }
};

// SuperAdmin: Quick Suspend / Reactivate Tenant Subscription
exports.updateTenantStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid tenant company id' });
    }
    if (!['active', 'trial', 'past_due', 'canceled', 'expired'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid subscription status' });
    }

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({ success: false, message: 'Company workspace not found' });
    }

    const actorCompanyId = req.user?.company?._id || req.user?.company;
    if (actorCompanyId && String(actorCompanyId) === String(company._id) && ['canceled', 'expired'].includes(status)) {
      return res.status(400).json({ success: false, message: 'You cannot suspend your own active workspace.' });
    }

    const previousStatus = company.subscription?.status;
    company.subscription.status = status;
    // If reactivating an expired workspace without future end date, grant 30 days
    if (status === 'active') {
      const end = company.subscription.currentPeriodEnd ? new Date(company.subscription.currentPeriodEnd) : null;
      if (!end || end <= new Date()) {
        company.subscription.currentPeriodStart = new Date();
        company.subscription.currentPeriodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      }
    }
    await company.save();

    const logActivity = require('../utils/activityLogger');
    await logActivity(req.user._id, 'update_tenant_status', 'subscription', 'Company', company._id, {
      companyName: company.name,
      previousStatus,
      newStatus: status,
    }, req.ip).catch(() => {});

    res.json({
      success: true,
      message: `Workspace "${company.name}" status changed to ${status.toUpperCase()}`,
      data: company,
    });
  } catch (error) {
    console.error('Error updating tenant status:', error);
    res.status(500).json({ success: false, message: 'Failed to update tenant status' });
  }
};

// SuperAdmin: Promo Coupon CRUD
exports.getCoupons = async (req, res) => {
  try {
    const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, data: coupons });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load promo coupons' });
  }
};

exports.createCoupon = async (req, res) => {
  try {
    const body = req.body || {};
    const code = String(body.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code || code.length < 3) {
      return res.status(400).json({ success: false, message: 'Coupon code must be at least 3 alphanumeric characters' });
    }

    const discountType = body.discountType === 'flat' ? 'flat' : 'percent';
    const discountValue = Number(body.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return res.status(400).json({ success: false, message: 'Discount value must be greater than zero' });
    }
    if (discountType === 'percent' && discountValue > 99) {
      return res.status(400).json({ success: false, message: 'Percentage discount cannot exceed 99%' });
    }

    const exists = await Coupon.exists({ code });
    if (exists) {
      return res.status(409).json({ success: false, message: `Coupon code "${code}" already exists` });
    }

    const coupon = await Coupon.create({
      code,
      description: String(body.description || '').trim(),
      discountType,
      discountValue,
      maxDiscountAmount: Math.max(0, Number(body.maxDiscountAmount) || 0),
      minOrderAmount: Math.max(0, Number(body.minOrderAmount) || 0),
      applicablePlans: Array.isArray(body.applicablePlans) && body.applicablePlans.length ? body.applicablePlans : ['all'],
      validUntil: body.validUntil ? new Date(body.validUntil) : null,
      maxUses: Math.max(0, Number(body.maxUses) || 0),
      isActive: body.isActive !== false,
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, message: `Promo code "${code}" created!`, data: coupon });
  } catch (error) {
    console.error('Error creating coupon:', error);
    res.status(500).json({ success: false, message: error.message || 'Failed to create promo coupon' });
  }
};

exports.toggleCouponStatus = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid coupon id' });
    }
    const coupon = await Coupon.findById(id);
    if (!coupon) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }
    coupon.isActive = req.body?.isActive !== undefined ? Boolean(req.body.isActive) : !coupon.isActive;
    await coupon.save();
    res.json({ success: true, message: `Coupon "${coupon.code}" ${coupon.isActive ? 'activated' : 'paused'}`, data: coupon });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update coupon' });
  }
};

exports.deleteCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid coupon id' });
    }
    const deleted = await Coupon.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Coupon not found' });
    }
    res.json({ success: true, message: `Coupon "${deleted.code}" deleted` });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete coupon' });
  }
};



