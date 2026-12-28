import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  FiCheck,
  FiZap,
  FiShield,
  FiUsers,
  FiTrendingUp,
  FiClock,
  FiCreditCard,
  FiAlertCircle,
  FiLayers,
  FiCheckCircle,
  FiPlus,
  FiCopy,
  FiSend,
  FiKey,
  FiSearch,
  FiFilter,
  FiHome,
  FiBookOpen,
  FiHeart,
  FiBriefcase,
  FiActivity,
  FiCalendar,
  FiEye,
  FiLogIn,
  FiSettings,
  FiExternalLink,
  FiDollarSign,
  FiFileText,
  FiMail,
  FiGlobe,
  FiX,
  FiMapPin,
  FiAward,
  FiHardDrive,
  FiDownload,
  FiSliders,
  FiPauseCircle,
  FiPlayCircle,
  FiEdit2,
  FiTag,
  FiTrash2,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { subscriptionService } from '../../services/subscriptionService';
import { triggerConfetti } from '../../utils/confetti';
import toast from '../../utils/toast';
import Loader from '../../components/common/Loader';
import './MySubscription.css';

let razorpayScriptPromise;

const loadRazorpayCheckout = () => {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayScriptPromise) {
    razorpayScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        razorpayScriptPromise = null;
        reject(new Error('Could not load Razorpay Checkout. Please try again.'));
      };
      document.body.appendChild(script);
    });
  }
  return razorpayScriptPromise;
};

const INDUSTRY_OPTIONS = [
  { id: 'real-estate', label: '🏢 Real Estate & Properties' },
  { id: 'institute', label: '🎓 Institute & Coaching Admissions' },
  { id: 'healthcare', label: '🏥 Healthcare, Clinic & Hospital' },
  { id: 'it-agency', label: '💻 IT Services & Software Agency' },
  { id: 'retail', label: '🛒 Retail & E-Commerce' },
  { id: 'gym', label: '🏋️ Gym & Fitness Center' },
  { id: 'salon', label: '💇 Salon & Spa Management' },
  { id: 'automotive', label: '🚗 Automotive & Garage Workshop' },
  { id: 'construction', label: '🏗️ Construction & Infrastructure' },
  { id: 'manufacturing', label: '🏭 Manufacturing & Factory' },
  { id: 'restaurant', label: '🍽️ Restaurant & Food Services' },
  { id: 'travel', label: '✈️ Travel & Tourism Agency' },
  { id: 'general', label: '🌐 General Business CRM' },
];

const MySubscription = () => {
  const { isSuperAdmin, user } = useAuth();
  const [activeTab, setActiveTab] = useState(isSuperAdmin ? 'tenants' : 'plans'); // 'tenants' | 'plans'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [plans, setPlans] = useState([]);
  const [subData, setSubData] = useState(null);
  const [tenants, setTenants] = useState([]);
  const [payments, setPayments] = useState([]);
  const [saasAnalytics, setSaasAnalytics] = useState(null);
  const [managePlans, setManagePlans] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null); // { code, discountType, discountValue, maxDiscountAmount }
  const [couponMsg, setCouponMsg] = useState('');
  const [showCouponModal, setShowCouponModal] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    description: '',
    discountType: 'percent',
    discountValue: 20,
    maxDiscountAmount: 0,
    maxUses: 0,
    validUntil: '',
  });
  const [billingCycle, setBillingCycle] = useState('monthly');
  const [selectedSuites, setSelectedSuites] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // SuperAdmin Search & Filter
  const [tenantSearch, setTenantSearch] = useState('');
  const [industryFilter, setIndustryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // SuperAdmin Plan Editor Modal
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState({
    name: '',
    slug: '',
    tagline: '',
    priceMonthly: 999,
    priceYearly: 9990,
    maxEmployees: 5,
    maxLeads: 1000,
    maxBranches: 1,
    maxStorageGB: 5,
    maxSuites: 1,
    featuresText: '',
    isPopular: false,
    isActive: true,
  });

  // Modal State for Onboarding New Business
  const [showOnboardModal, setShowOnboardModal] = useState(false);
  const [newTenantCreds, setNewTenantCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  // New Tenant Form
  // 360° Drawer / Modal state
  const [selectedTenantId, setSelectedTenantId] = useState(null);
  const [tenantDetails, setTenantDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsTab, setDetailsTab] = useState('overview'); // 'overview' | 'subscription' | 'profile' | 'team'

  // Edit Subscription in 360° modal
  const [editSubForm, setEditSubForm] = useState({
    planSlug: 'pro',
    status: 'active',
    extendDays: '',
    expiryDate: '',
    allowedSuites: [],
  });

  // Edit Profile in 360° modal
  const [editProfileForm, setEditProfileForm] = useState({
    name: '',
    email: '',
    phone: '',
    industry: '',
    upiId: '',
    upiName: '',
    gstin: '',
  });

  // Reset Password Modal state
  const [resetPwdTenant, setResetPwdTenant] = useState(null);
  const [newPasswordVal, setNewPasswordVal] = useState('Welcome@2026');
  const [resetSuccessCreds, setResetSuccessCreds] = useState(null);

  const [onboardForm, setOnboardForm] = useState({
    companyName: '',
    ownerName: '',
    ownerEmail: '',
    ownerPhone: '',
    password: 'Welcome@2026',
    industry: 'general',
    planSlug: 'pro',
    durationMonths: '12',
  });

  // Company settings form
  const [companyForm, setCompanyForm] = useState({
    name: '',
    email: '',
    phone: '',
    upiId: '',
    upiName: '',
    gstin: '',
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const tasks = [
        subscriptionService.getPlans(),
        subscriptionService.getMySubscription(),
        subscriptionService.getPayments({ mine: true }),
      ];

      if (isSuperAdmin) {
        tasks.push(
          subscriptionService.getAllTenants(),
          subscriptionService.getSaasAnalytics(),
          subscriptionService.getManagePlans(),
          subscriptionService.getCoupons()
        );
      }

      const [plansRes, mySubRes, paymentsRes, tenantsRes, analyticsRes, managePlansRes, couponsRes] = await Promise.all(tasks);

      if (plansRes.data?.data) {
        setPlans(plansRes.data.data);
      }

      if (paymentsRes?.data?.data) {
        setPayments(paymentsRes.data.data);
      }

      if (analyticsRes?.data?.data) {
        setSaasAnalytics(analyticsRes.data.data);
      }

      if (managePlansRes?.data?.data) {
        setManagePlans(managePlansRes.data.data);
      }

      if (couponsRes?.data?.data) {
        setCoupons(couponsRes.data.data);
      }

      if (mySubRes.data?.data) {
        const d = mySubRes.data.data;
        setSubData(d);
        const assignedSuites = d.subscription?.allowedSuites || [];
        setSelectedSuites(
          assignedSuites.includes('all') || assignedSuites.length === 0
            ? (d.company?.industry && d.company.industry !== 'general' ? [d.company.industry] : [])
            : assignedSuites
        );
        if (d.subscription?.billingCycle) {
          setBillingCycle(d.subscription.billingCycle);
        }
        if (d.company) {
          setCompanyForm({
            name: d.company.name || '',
            email: d.company.email || '',
            phone: d.company.phone || '',
            upiId: d.company.upiId || '',
            upiName: d.company.upiName || '',
            gstin: d.company.gstin || '',
          });
        }
      }

      if (tenantsRes?.data?.data) {
        setTenants(tenantsRes.data.data);
      }
    } catch (err) {
      console.error('Error loading subscription info:', err);
      setError(err.response?.data?.message || 'Failed to load subscription details');
    } finally {
      setLoading(false);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpgrade = async (planSlug) => {
    setSaving(true);
    setError('');
    try {
      await loadRazorpayCheckout();
      const orderRes = await subscriptionService.createPaymentOrder({
        planSlug,
        billingCycle,
        couponCode: appliedCoupon?.code || '',
      });
      const order = orderRes.data?.data;
      if (!order?.keyId || !order?.orderId || !window.Razorpay) {
        throw new Error('Payment checkout could not be initialized. Please try again.');
      }

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'Radhix CRM',
        description: `${order.planName} subscription`,
        order_id: order.orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#4f46e5' },
        handler: async (paymentResponse) => {
          setSaving(true);
          setError('');
          try {
            const verified = await subscriptionService.verifyPayment(paymentResponse);
            setNotice(verified.data?.message || 'Payment verified and subscription activated.');
            if (verified.data?.data?.status === 'processing') {
              await new Promise((resolve) => setTimeout(resolve, 1500));
            }
            await fetchData();
          } catch (err) {
            setError(err.response?.data?.message || err.message || 'Payment verification failed. Contact support with your payment ID.');
          } finally {
            setSaving(false);
          }
        },
        modal: {
          ondismiss: () => setSaving(false),
        },
      });

      checkout.on('payment.failed', (event) => {
        setError(event.error?.description || 'Payment failed. Please try again.');
        setSaving(false);
      });
      checkout.open();
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Could not start secure checkout');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadInvoice = async (payment) => {
    try {
      const response = await subscriptionService.downloadPaymentInvoice(payment._id);
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Subscription-Invoice-${payment.invoiceNumber || payment._id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to download subscription invoice PDF');
    }
  };

  const handleSaveCompany = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const maxSuites = subData?.plan?.maxSuites || 1;
      if (selectedSuites.length > maxSuites) {
        setError(`Your current plan allows up to ${maxSuites} selected industry suite(s).`);
        return;
      }
      const res = await subscriptionService.updateCompanySettings({
        ...companyForm,
        allowedSuites: selectedSuites,
      });
      setNotice(res.data?.message || 'Company settings saved successfully');
      await fetchData();
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save company settings');
    } finally {
      setSaving(false);
    }
  };

  // SuperAdmin: Onboard New Business
  const handleOnboardSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await subscriptionService.createTenant(onboardForm);
      if (res.data?.success) {
        triggerConfetti();
        setNewTenantCreds(res.data.data?.credentials);
        setNotice('Business account and admin login successfully created!');
        setOnboardForm({
          companyName: '',
          ownerName: '',
          ownerEmail: '',
          ownerPhone: '',
          password: 'Welcome@2026',
          industry: 'general',
          planSlug: 'pro',
          durationMonths: '12',
        });
        // Refresh tenants list
        const refreshed = await subscriptionService.getAllTenants();
        if (refreshed.data?.data) {
          setTenants(refreshed.data.data);
        }
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create business account');
    } finally {
      setSaving(false);
    }
  };

  // SuperAdmin: Extend Subscription Days
  const handleExtendDays = async (companyId, days) => {
    setSaving(true);
    setError('');
    try {
      await subscriptionService.updateTenantSubscription(companyId, { extendDays: days });
      setNotice(`Subscription successfully extended by ${days} days!`);
      const refreshed = await subscriptionService.getAllTenants();
      if (refreshed.data?.data) {
        setTenants(refreshed.data.data);
      }
      setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to extend subscription');
    } finally {
      setSaving(false);
    }
  };

  // Open 360° Details
  const handleOpenTenantDetails = async (tenantId, defaultTab = 'overview') => {
    setSelectedTenantId(tenantId);
    setDetailsTab(defaultTab);
    setLoadingDetails(true);
    try {
      const res = await subscriptionService.getTenantDetails(tenantId);
      if (res.data?.data) {
        const d = res.data.data;
        setTenantDetails(d);
        const rawInd = String(d.company?.industry || 'general').toLowerCase().trim();
        const hasExplicitSuites = Array.isArray(d.company?.subscription?.allowedSuites);
        const storedSuites = hasExplicitSuites
          ? d.company.subscription.allowedSuites.filter((s) => s && s !== 'general')
          : [];
        setEditSubForm({
          planSlug: d.company?.subscription?.planSlug || 'starter',
          status: d.company?.subscription?.status || 'active',
          extendDays: '',
          expiryDate: d.company?.subscription?.currentPeriodEnd ? new Date(d.company.subscription.currentPeriodEnd).toISOString().slice(0, 10) : '',
          allowedSuites: hasExplicitSuites
            ? storedSuites
            : (rawInd && rawInd !== 'general' && rawInd !== 'all' ? [rawInd] : []),
        });
        setEditProfileForm({
          name: d.company?.name || '',
          email: d.company?.email || '',
          phone: d.company?.phone || '',
          industry: d.company?.industry || '',
          upiId: d.company?.upiId || '',
          upiName: d.company?.upiName || '',
          gstin: d.company?.gstin || '',
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load business details');
    } finally {
      setLoadingDetails(false);
    }
  };

  // Impersonate Tenant (Super Admin only, explicit confirmation + audit-logged on server)
  const handleImpersonate = async (tenantId, tenantName = '') => {
    const label = tenantName || tenants.find((t) => t._id === tenantId)?.name || 'this tenant workspace';
    const confirmed = window.confirm(
      `Login As "${label}"?\n\nYou will temporarily enter this tenant's workspace as its Owner/Admin. This action is recorded in the Audit Log.`
    );
    if (!confirmed) return;
    try {
      setSaving(true);
      const res = await subscriptionService.impersonateTenant(tenantId);
      if (res.data?.success) {
        // Backup current Super Admin session
        const currentBackup = {
          token: localStorage.getItem('token'),
          sessionId: localStorage.getItem('sessionId'),
          user: user,
        };
        localStorage.setItem('radhix_impersonation_backup', JSON.stringify(currentBackup));

        // Save tenant user session
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('sessionId', res.data.sessionId);
        localStorage.setItem('user', JSON.stringify(res.data.data));

        // Lock suite to tenant's industry (never force Real Estate for General businesses)
        const ind = String(res.data.data?.company?.industry || 'general').toLowerCase().trim();
        if (ind && ind !== 'general') {
          localStorage.setItem('radhix_active_industry_suite', ind);
        } else {
          localStorage.removeItem('radhix_active_industry_suite');
        }

        triggerConfetti();
        setNotice(`Logging in as ${res.data.data?.company?.name || 'Tenant'}...`);

        setTimeout(() => {
          window.location.href = '/dashboard';
        }, 500);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to login as tenant');
    } finally {
      setSaving(false);
    }
  };

  // Save Subscription Updates from 360° modal
  const handleSaveSubscriptionChanges = async (e) => {
    e.preventDefault();
    if (!selectedTenantId) return;
    setSaving(true);
    try {
      const payload = {
        planSlug: editSubForm.planSlug,
        status: editSubForm.status,
        allowedSuites: editSubForm.allowedSuites,
      };
      if (editSubForm.extendDays) {
        payload.extendDays = editSubForm.extendDays;
      } else if (editSubForm.expiryDate) {
        payload.expiryDate = editSubForm.expiryDate;
      }

      await subscriptionService.updateTenantSubscription(selectedTenantId, payload);
      setNotice('Subscription details updated successfully!');
      triggerConfetti();
      await handleOpenTenantDetails(selectedTenantId, 'subscription');
      const refreshed = await subscriptionService.getAllTenants();
      if (refreshed.data?.data) setTenants(refreshed.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update subscription');
    } finally {
      setSaving(false);
    }
  };

  // Save Profile Updates from 360° modal
  const handleSaveProfileChanges = async (e) => {
    e.preventDefault();
    if (!selectedTenantId) return;
    setSaving(true);
    try {
      await subscriptionService.updateTenantCompanyProfile(selectedTenantId, editProfileForm);
      setNotice('Business profile & UPI details updated successfully!');
      triggerConfetti();
      await handleOpenTenantDetails(selectedTenantId, 'profile');
      const refreshed = await subscriptionService.getAllTenants();
      if (refreshed.data?.data) setTenants(refreshed.data.data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update company profile');
    } finally {
      setSaving(false);
    }
  };

  // Submit Password Reset
  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPwdTenant?._id) return;
    setSaving(true);
    try {
      const res = await subscriptionService.resetTenantPassword(resetPwdTenant._id, { newPassword: newPasswordVal });
      if (res.data?.success) {
        setResetSuccessCreds(res.data.credentials);
        triggerConfetti();
        setNotice('Password reset successfully!');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleTenantStatus = async (tenant) => {
    const currentStatus = String(tenant?.subscription?.status || 'trial').toLowerCase();
    const nextStatus = ['canceled', 'cancelled', 'expired', 'past_due'].includes(currentStatus) ? 'active' : 'canceled';
    const label = nextStatus === 'active' ? 'Activate' : 'Suspend';
    if (!window.confirm(`${label} workspace "${tenant.name}"? This action is logged in the audit trail.`)) return;
    setSaving(true);
    setError('');
    try {
      const res = await subscriptionService.updateTenantStatus(tenant._id, nextStatus);
      setNotice(res.data?.message || `Workspace "${tenant.name}" ${label.toLowerCase()}d.`);
      toast?.success?.(res.data?.message || `Workspace "${tenant.name}" ${label.toLowerCase()}d.`);
      await fetchData();
      setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update workspace status';
      setError(msg);
      toast?.error?.(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleOpenPlanModal = (plan = null) => {
    if (plan) {
      setEditingPlanId(plan._id);
      setPlanForm({
        name: plan.name || '',
        slug: plan.slug || '',
        tagline: plan.tagline || '',
        priceMonthly: plan.priceMonthly ?? 0,
        priceYearly: plan.priceYearly ?? 0,
        maxEmployees: plan.limits?.maxEmployees ?? 5,
        maxLeads: plan.limits?.maxLeads ?? 1000,
        maxBranches: plan.limits?.maxBranches ?? 1,
        maxStorageGB: plan.limits?.maxStorageGB ?? 5,
        maxSuites: plan.maxSuites ?? 1,
        featuresText: Array.isArray(plan.features) ? plan.features.join('\n') : '',
        isPopular: Boolean(plan.isPopular),
        isActive: plan.isActive !== false,
      });
    } else {
      setEditingPlanId(null);
      setPlanForm({
        name: '',
        slug: '',
        tagline: '',
        priceMonthly: 1999,
        priceYearly: 19990,
        maxEmployees: 15,
        maxLeads: 5000,
        maxBranches: 2,
        maxStorageGB: 15,
        maxSuites: 2,
        featuresText: 'Up to 15 Team Members\nUp to 5,000 Active Leads\n2 Industry Suites Included',
        isPopular: false,
        isActive: true,
      });
    }
    setShowPlanModal(true);
  };

  const handleSavePlan = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        name: planForm.name,
        slug: planForm.slug,
        tagline: planForm.tagline,
        priceMonthly: Number(planForm.priceMonthly),
        priceYearly: Number(planForm.priceYearly),
        maxSuites: Number(planForm.maxSuites),
        featuresText: planForm.featuresText,
        isPopular: planForm.isPopular,
        isActive: planForm.isActive,
        limits: {
          maxEmployees: Number(planForm.maxEmployees),
          maxLeads: Number(planForm.maxLeads),
          maxBranches: Number(planForm.maxBranches),
          maxStorageGB: Number(planForm.maxStorageGB),
        },
      };
      const res = editingPlanId
        ? await subscriptionService.updatePlan(editingPlanId, payload)
        : await subscriptionService.createPlan(payload);
      setNotice(res.data?.message || 'Plan saved successfully');
      setShowPlanModal(false);
      await fetchData();
      setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save subscription plan');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyCoupon = async () => {
    const clean = couponInput.trim().toUpperCase();
    if (!clean) {
      setAppliedCoupon(null);
      setCouponMsg('');
      return;
    }
    setError('');
    setCouponMsg('');
    try {
      const targetPlanSlug = plans.find((p) => p.isPopular)?.slug || plans[0]?.slug || 'pro';
      const res = await subscriptionService.validateCoupon({
        couponCode: clean,
        planSlug: targetPlanSlug,
        billingCycle,
      });
      if (res.data?.success) {
        setAppliedCoupon(res.data.data);
        setCouponMsg(res.data.message);
        toast.success(res.data.message, 'Promo Applied');
      }
    } catch (err) {
      setAppliedCoupon(null);
      const msg = err.response?.data?.message || 'Invalid promo code';
      setError(msg);
      toast.error(msg, 'Promo Code');
    }
  };

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await subscriptionService.createCoupon(couponForm);
      if (res.data?.success) {
        setNotice(res.data.message);
        setShowCouponModal(false);
        setCouponForm({
          code: '',
          description: '',
          discountType: 'percent',
          discountValue: 20,
          maxDiscountAmount: 0,
          maxUses: 0,
          validUntil: '',
        });
        await fetchData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create coupon');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCoupon = async (c) => {
    try {
      await subscriptionService.toggleCoupon(c._id, !c.isActive);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update coupon');
    }
  };

  const handleDeleteCoupon = async (c) => {
    if (!window.confirm(`Delete promo coupon "${c.code}"?`)) return;
    try {
      await subscriptionService.deleteCoupon(c._id);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete coupon');
    }
  };

  // Filtered Tenants List
  const filteredTenants = useMemo(() => {
    const q = tenantSearch.trim().toLowerCase();
    const now = Date.now();
    const fiveDaysMs = 5 * 24 * 60 * 60 * 1000;
    return tenants.filter((t) => {
      const matchesIndustry = industryFilter === 'all' || t.industry === industryFilter;
      const sub = t.subscription || {};
      const st = String(sub.status || 'trial').toLowerCase();
      const rawEnd = st === 'trial' ? sub.trialEndsAt || sub.currentPeriodEnd : sub.currentPeriodEnd;
      const endMs = rawEnd ? new Date(rawEnd).getTime() : 0;
      const isExpiredNow = !['trial', 'active'].includes(st) || !endMs || endMs <= now;
      const isExpiringSoon = !isExpiredNow && endMs - now <= fiveDaysMs;

      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' && st === 'active' && !isExpiredNow) ||
        (statusFilter === 'trial' && st === 'trial' && !isExpiredNow) ||
        (statusFilter === 'expiring' && isExpiringSoon) ||
        (statusFilter === 'expired' && isExpiredNow);

      const matchesSearch =
        !q ||
        t.name?.toLowerCase().includes(q) ||
        t.owner?.name?.toLowerCase().includes(q) ||
        t.owner?.email?.toLowerCase().includes(q) ||
        t.email?.toLowerCase().includes(q);
      return matchesIndustry && matchesStatus && matchesSearch;
    });
  }, [tenants, tenantSearch, industryFilter, statusFilter]);

  const copyCredentialsText = () => {
    if (!newTenantCreds) return;
    const text = `🎉 Welcome to Radhix CRM!\n\nYour business account has been activated:\n🏢 Company: ${newTenantCreds.companyName}\n🌐 Login URL: ${window.location.origin}/login\n📧 Email: ${newTenantCreds.email}\n🔑 Password: ${newTenantCreds.password}\n\nPlease login and set up your team.`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  if (loading) {
    return (
      <div className="sub-loading-container">
        <Loader />
        <p>Loading subscription details & usage quotas...</p>
      </div>
    );
  }

  const currentPlanSlug = subData?.subscription?.planSlug || 'starter';
  const usage = subData?.usage || {};
  const status = subData?.subscription?.status || 'trial';

  return (
    <div className="subscription-container animate-fade-in">
      {notice && (
        <div className="sub-alert success">
          <FiCheckCircle />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')}>✕</button>
        </div>
      )}

      {error && (
        <div className="sub-alert error">
          <FiAlertCircle />
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>✕</button>
        </div>
      )}

      {/* SUPERADMIN NAVIGATION TABS */}
      {isSuperAdmin && (
        <div className="superadmin-sub-tabs">
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'tenants' ? 'active' : ''}`}
            onClick={() => setActiveTab('tenants')}
          >
            <FiShield style={{ marginRight: '6px' }} />
            🏢 SaaS Client Businesses ({tenants.length})
          </button>
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'plans' ? 'active' : ''}`}
            onClick={() => setActiveTab('plans')}
          >
            <FiZap style={{ marginRight: '6px' }} />
            💎 Plans, Pricing &amp; My Quotas
          </button>
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'plans-admin' ? 'active' : ''}`}
            onClick={() => setActiveTab('plans-admin')}
          >
            <FiSliders style={{ marginRight: '6px' }} />
            Plan Manager ({managePlans.length})
          </button>
          <button
            type="button"
            className={`sa-tab-btn ${activeTab === 'coupons' ? 'active' : ''}`}
            onClick={() => setActiveTab('coupons')}
          >
            <FiTag style={{ marginRight: '6px' }} />
            Promo Coupons ({coupons.length})
          </button>
        </div>
      )}

      {/* TAB 1: SUPERADMIN TENANTS ONBOARDING MANAGER */}
      {isSuperAdmin && activeTab === 'tenants' && (
        <div className="saas-tenants-manager">
          <div className="tenants-header-panel">
            <div className="th-info">
              <h2>SaaS Business Accounts & Provisioning Hub</h2>
              <p>
                Onboard new business clients, generate admin login credentials, and manage active
                client subscriptions.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary onboard-btn"
              onClick={() => {
                setNewTenantCreds(null);
                setShowOnboardModal(true);
              }}
            >
              <FiPlus /> Onboard New Business
            </button>
          </div>

          {/* Tenants Metric Pulse & SaaS Revenue Analytics */}
          <div className="tenants-metrics-grid">
            <div className="tm-card">
              <span className="tm-label">Estimated MRR</span>
              <div className="tm-value active-count">
                ₹{Number(saasAnalytics?.estimatedMRR || 0).toLocaleString('en-IN')}
              </div>
              <span className="tm-subtitle">
                ARR: ₹{Number(saasAnalytics?.estimatedARR || 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="tm-card">
              <span className="tm-label">Verified Collected Revenue</span>
              <div className="tm-value">
                ₹{Number(saasAnalytics?.totalCollectedRevenue || 0).toLocaleString('en-IN')}
              </div>
              <span className="tm-subtitle">
                This month: ₹{Number(saasAnalytics?.currentMonthRevenue || 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="tm-card">
              <span className="tm-label">Active / Trial Tenants</span>
              <div className="tm-value">
                {saasAnalytics?.activePaidCount ?? tenants.filter((t) => t.subscription?.status === 'active').length}
                <span style={{ fontSize: '14px', fontWeight: 600, color: '#64748b', marginLeft: '6px' }}>
                  / {saasAnalytics?.trialCount ?? tenants.filter((t) => t.subscription?.status === 'trial').length} trial
                </span>
              </div>
              <span className="tm-subtitle">Out of {tenants.length} total businesses</span>
            </div>
            <div className="tm-card">
              <span className="tm-label">Expiring / Suspended</span>
              <div className="tm-value trial-count">
                {saasAnalytics?.expiringSoonCount || 0} / {saasAnalytics?.expiredOrSuspendedCount || 0}
              </div>
              <span className="tm-subtitle">Due within 5 days / inactive</span>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="tenants-filter-bar">
            <div className="filter-search-box">
              <FiSearch />
              <input
                type="text"
                placeholder="Search by company name, owner name, or email..."
                value={tenantSearch}
                onChange={(e) => setTenantSearch(e.target.value)}
              />
            </div>
            <div className="industry-dropdown-wrapper">
              <FiFilter className="filter-icon" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Paid</option>
                <option value="trial">Free Trials</option>
                <option value="expiring">Expiring Within 5 Days</option>
                <option value="expired">Expired / Suspended</option>
              </select>
            </div>
            <div className="industry-dropdown-wrapper">
              <FiFilter className="filter-icon" />
              <select
                value={industryFilter}
                onChange={(e) => setIndustryFilter(e.target.value)}
              >
                <option value="all">All Industry Suites</option>
                {INDUSTRY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Tenants Table */}
          <div className="tenants-table-wrapper">
            <table className="ep-table tenants-table">
              <thead>
                <tr>
                  <th>Business / Company</th>
                  <th>Owner &amp; Login</th>
                  <th>Industry Suite</th>
                  <th>Subscription Tier</th>
                  <th>Validity / Renews</th>
                  <th>Status</th>
                  <th>Quick Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredTenants.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                      No business accounts found matching your filters. Click &quot;Onboard New Business&quot; to create one!
                    </td>
                  </tr>
                ) : (
                  filteredTenants.map((t) => {
                    const sub = t.subscription || {};
                    const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd).toLocaleDateString() : 'N/A';
                    return (
                      <tr key={t._id} className="tenant-table-row">
                        <td
                          className="clickable-cell"
                          onClick={() => handleOpenTenantDetails(t._id, 'overview')}
                          title="Click to view 360° Business Profile & Usage"
                        >
                          <div className="tenant-name-badge">
                            <span className="tenant-logo-mini">
                              {t.branding?.logo ? (
                                <img src={t.branding.logo} alt={t.name} />
                              ) : (
                                t.name.slice(0, 2).toUpperCase()
                              )}
                            </span>
                            <div>
                              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{t.name}</div>
                              <div style={{ fontSize: '11.5px', color: '#64748b' }}>Phone: {t.phone || 'N/A'}</div>
                            </div>
                          </div>
                        </td>
                        <td
                          className="clickable-cell"
                          onClick={() => handleOpenTenantDetails(t._id, 'overview')}
                          title="Click to view 360° Business Profile & Usage"
                        >
                          <div style={{ fontWeight: 600 }}>{t.owner?.name || 'Owner'}</div>
                          <div style={{ fontSize: '11.5px', color: '#64748b' }}>{t.owner?.email || t.email}</div>
                        </td>
                        <td>
                          <span className="industry-chip">
                            {t.industry?.replace(/-/g, ' ').toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <span className={`plan-chip ${sub.planSlug || 'starter'}`}>
                            {sub.planSlug?.toUpperCase() || 'STARTER'}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: '12.5px', fontWeight: 500 }}>{end}</div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>{sub.billingCycle || 'monthly'}</div>
                        </td>
                        <td>
                          <span className={`ep-status-badge status-${sub.status === 'active' ? 'active' : 'pending'}`}>
                            {sub.status || 'Active'}
                          </span>
                        </td>
                        <td>
                          <div className="tenant-actions-cell">
                            <button
                              type="button"
                              className="btn-action-view"
                              title="View full 360° Business Profile, Usage & Analytics"
                              onClick={() => handleOpenTenantDetails(t._id, 'overview')}
                            >
                              <FiEye /> View 360°
                            </button>
                            <button
                              type="button"
                              className="btn-action-impersonate"
                              title="Login as this tenant to verify & manage their account"
                              onClick={() => handleImpersonate(t._id, t.name)}
                            >
                              <FiLogIn /> Login As
                            </button>
                            <button
                              type="button"
                              className="btn-action-manage"
                              title="Manage subscription, change plan or validity"
                              onClick={() => handleOpenTenantDetails(t._id, 'subscription')}
                            >
                              <FiSettings />
                            </button>
                            <button
                              type="button"
                              className="btn-action-key"
                              title="Reset admin login password"
                              onClick={() => {
                                setResetPwdTenant(t);
                                setNewPasswordVal('Welcome@2026');
                                setResetSuccessCreds(null);
                              }}
                            >
                              <FiKey />
                            </button>
                            <button
                              type="button"
                              className="btn-extend"
                              title="Extend subscription by 30 days"
                              onClick={() => handleExtendDays(t._id, 30)}
                            >
                              +30d
                            </button>
                            <button
                              type="button"
                              className="btn-extend-year"
                              title="Extend subscription by 1 Year (365 days)"
                              onClick={() => handleExtendDays(t._id, 365)}
                            >
                              +1yr
                            </button>
                            <button
                              type="button"
                              className={['canceled', 'expired', 'past_due'].includes(String(sub.status || '').toLowerCase()) ? 'btn-extend' : 'btn-action-suspend'}
                              title={['canceled', 'expired', 'past_due'].includes(String(sub.status || '').toLowerCase()) ? 'Reactivate Workspace' : 'Suspend Workspace'}
                              onClick={() => handleToggleTenantStatus(t)}
                            >
                              {['canceled', 'expired', 'past_due'].includes(String(sub.status || '').toLowerCase())
                                ? <FiPlayCircle />
                                : <FiPauseCircle />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: SUPERADMIN DYNAMIC SAAS PLAN MANAGER */}
      {isSuperAdmin && activeTab === 'plans-admin' && (
        <div className="saas-tenants-manager">
          <div className="tenants-header-panel">
            <div className="th-info">
              <h2>SaaS Plan Catalog, Pricing &amp; Resource Quotas</h2>
              <p>
                Update live plan prices, seat/lead/branch quotas, industry suite limits, and feature descriptions shown to customers.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary onboard-btn"
              onClick={() => handleOpenPlanModal(null)}
            >
              <FiPlus /> Create Custom Plan
            </button>
          </div>

          <div className="tenants-table-wrapper">
            <table className="ep-table tenants-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Monthly / Yearly</th>
                  <th>Quotas (Seats / Leads / Branches / Storage)</th>
                  <th>Suites Limit</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {managePlans.map((pl) => (
                  <tr key={pl._id || pl.slug}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{pl.name}</div>
                      <small style={{ color: '#64748b' }}>slug: {pl.slug}</small>
                    </td>
                    <td>
                      <strong>₹{Number(pl.priceMonthly || 0).toLocaleString('en-IN')}/mo</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>
                        ₹{Number(pl.priceYearly || 0).toLocaleString('en-IN')}/yr
                      </div>
                    </td>
                    <td style={{ fontSize: '12.5px' }}>
                      {pl.limits?.maxEmployees || 0} Staff · {Number(pl.limits?.maxLeads || 0).toLocaleString()} Leads · {pl.limits?.maxBranches || 1} Branches · {pl.limits?.maxStorageGB || 5} GB
                    </td>
                    <td>{pl.maxSuites || 1} / 11 Suites</td>
                    <td>
                      <span className={`ep-status-badge status-${pl.isActive !== false ? 'active' : 'pending'}`}>
                        {pl.isActive !== false ? 'ACTIVE' : 'HIDDEN'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn-action-view"
                        onClick={() => handleOpenPlanModal(pl)}
                      >
                        <FiEdit2 /> Edit Plan
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: SUPERADMIN PROMO COUPONS */}
      {isSuperAdmin && activeTab === 'coupons' && (
        <div className="saas-tenants-manager">
          <div className="tenants-header-panel">
            <div className="th-info">
              <h2>Promo Codes &amp; Discount Campaigns</h2>
              <p>Create percentage or flat discount codes that automatically apply at Razorpay checkout.</p>
            </div>
            <button
              type="button"
              className="btn btn-primary onboard-btn"
              onClick={() => setShowCouponModal(true)}
            >
              <FiPlus /> Create Promo Code
            </button>
          </div>

          <div className="tenants-table-wrapper">
            <table className="ep-table tenants-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Discount</th>
                  <th>Usage</th>
                  <th>Valid Until</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {coupons.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                      No promo coupons yet. Click &quot;Create Promo Code&quot; to launch a discount campaign.
                    </td>
                  </tr>
                ) : (
                  coupons.map((c) => (
                    <tr key={c._id}>
                      <td>
                        <strong style={{ fontFamily: 'monospace', fontSize: '14px' }}>{c.code}</strong>
                        {c.description && <div style={{ fontSize: '11.5px', color: '#64748b' }}>{c.description}</div>}
                      </td>
                      <td style={{ fontWeight: 700 }}>
                        {c.discountType === 'flat' ? `₹${c.discountValue} OFF` : `${c.discountValue}% OFF`}
                        {c.maxDiscountAmount > 0 && c.discountType === 'percent' && (
                          <div style={{ fontSize: '11px', color: '#64748b' }}>Max ₹{c.maxDiscountAmount}</div>
                        )}
                      </td>
                      <td>
                        {c.usedCount || 0} / {c.maxUses > 0 ? c.maxUses : '∞'}
                      </td>
                      <td>{c.validUntil ? new Date(c.validUntil).toLocaleDateString('en-IN') : 'No Expiry'}</td>
                      <td>
                        <span className={`ep-status-badge status-${c.isActive ? 'active' : 'pending'}`}>
                          {c.isActive ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </td>
                      <td>
                        <div className="tenant-actions-cell">
                          <button
                            type="button"
                            className="btn-action-view"
                            onClick={() => handleToggleCoupon(c)}
                          >
                            {c.isActive ? <FiPauseCircle /> : <FiPlayCircle />} {c.isActive ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            className="btn-action-suspend"
                            onClick={() => handleDeleteCoupon(c)}
                          >
                            <FiTrash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PLANS & RESOURCE USAGE (Original / Customer View) */}
      {(!isSuperAdmin || activeTab === 'plans') && (
        <>
          {/* TOP SUMMARY BANNER */}
          <div className="sub-header-banner">
            <div className="banner-left">
              <div className="badge-row">
                <span className={`status-pill ${status}`}>
                  <span className="dot" />
                  {status === 'trial' ? `Free Trial (${usage.daysRemaining} days left)` : status.toUpperCase()}
                </span>
                <span className="current-plan-badge">
                  Active: {subData?.plan?.name || 'Professional'}
                </span>
              </div>
              <h1>SaaS Subscription & Resource Quotas</h1>
              <p>
                Scale team members, active leads, and unlock industry suites for{' '}
                <strong>{subData?.company?.name || 'Your Company'}</strong>.
              </p>
            </div>

            <div className="billing-cycle-toggle">
              <span className={billingCycle === 'monthly' ? 'active' : ''}>Monthly</span>
              <button
                type="button"
                className={`toggle-switch ${billingCycle === 'yearly' ? 'on' : ''}`}
                onClick={() => setBillingCycle((prev) => (prev === 'monthly' ? 'yearly' : 'monthly'))}
                title="Toggle Monthly or Annual Billing"
              >
                <span className="switch-handle" />
              </button>
              <span className={billingCycle === 'yearly' ? 'active' : ''}>
                Yearly <span className="discount-tag">Save ~20%</span>
              </span>
            </div>
          </div>

          {/* RESOURCE USAGE METERS */}
          <div className="usage-grid">
            <div className="usage-card">
              <div className="usage-header">
                <div className="usage-icon-box users">
                  <FiUsers />
                </div>
                <div>
                  <span className="usage-title">Team Members</span>
                  <h3>
                    {usage.employees?.current || 0} / {usage.employees?.limit || 25}
                  </h3>
                </div>
              </div>
              <div className="progress-bar-bg">
                <div
                  className={`progress-fill ${usage.employees?.percentage > 85 ? 'danger' : ''}`}
                  style={{ width: `${usage.employees?.percentage || 0}%` }}
                />
              </div>
              <div className="usage-footer">
                <span>{usage.employees?.percentage || 0}% of quota utilized</span>
                <span>{Math.max(0, (usage.employees?.limit || 25) - (usage.employees?.current || 0))} seats left</span>
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <div className="usage-icon-box leads">
                  <FiTrendingUp />
                </div>
                <div>
                  <span className="usage-title">Active Leads & Contacts</span>
                  <h3>
                    {usage.leads?.current || 0} / {usage.leads?.limit || 10000}
                  </h3>
                </div>
              </div>
              <div className="progress-bar-bg">
                <div
                  className={`progress-fill ${usage.leads?.percentage > 85 ? 'danger' : ''}`}
                  style={{ width: `${usage.leads?.percentage || 0}%` }}
                />
              </div>
              <div className="usage-footer">
                <span>{usage.leads?.percentage || 0}% of quota utilized</span>
                <span>Capacity for growth</span>
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <div className="usage-icon-box" style={{ background: '#dcfce7', color: '#15803d' }}>
                  <FiHardDrive />
                </div>
                <div>
                  <span className="usage-title">File Storage</span>
                  <h3>
                    {usage.storage?.currentGB || 0} / {usage.storage?.limitGB || 5} GB
                  </h3>
                </div>
              </div>
              <div className="progress-bar-bg">
                <div
                  className={`progress-fill ${usage.storage?.percentage > 85 ? 'danger' : ''}`}
                  style={{ width: `${usage.storage?.percentage || 0}%` }}
                />
              </div>
              <div className="usage-footer">
                <span>{usage.storage?.percentage || 0}% of quota utilized</span>
                <span>Workspace file uploads</span>
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <div className="usage-icon-box clock">
                  <FiClock />
                </div>
                <div>
                  <span className="usage-title">Billing Renewal</span>
                  <h3>{usage.daysRemaining || 0} Days</h3>
                </div>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-fill clock"
                  style={{ width: `${Math.min(100, ((usage.daysRemaining || 0) / 30) * 100)}%` }}
                />
              </div>
              <div className="usage-footer">
                <span>Expires: {new Date(subData?.subscription?.currentPeriodEnd || Date.now()).toLocaleDateString()}</span>
                <span>Manual renewal required</span>
              </div>
            </div>

            <div className="usage-card">
              <div className="usage-header">
                <div className="usage-icon-box" style={{ background: '#e0e7ff', color: '#4338ca' }}>
                  <FiMapPin />
                </div>
                <div>
                  <span className="usage-title">Branch Hubs</span>
                  <h3>
                    {currentPlanSlug === 'enterprise' ? 'Unlimited' : `${usage.branches?.current || 1} / ${usage.branches?.limit || 1}`}
                  </h3>
                </div>
              </div>
              <div className="progress-bar-bg">
                <div
                  className="progress-fill"
                  style={{
                    width: `${currentPlanSlug === 'enterprise' ? 100 : Math.min(100, usage.branches?.percentage || 33)}%`,
                    background: '#4f46e5',
                  }}
                />
              </div>
              <div className="usage-footer">
                <span>{currentPlanSlug === 'enterprise' ? 'All hubs unlocked' : `${usage.branches?.percentage || 0}% quota used`}</span>
                <span>
                  <a href="/branches" style={{ color: '#4f46e5', fontWeight: 700, textDecoration: 'none' }}>
                    Open Hub →
                  </a>
                </span>
              </div>
            </div>
          </div>

          {/* VIP ACCOUNT MANAGER & 99.9% SLA BANNER */}
          {currentPlanSlug === 'enterprise' ? (
            <div style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)',
              borderRadius: '16px',
              padding: '24px 28px',
              color: '#ffffff',
              marginBottom: '32px',
              boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '20px',
              border: '1px solid #312e81',
            }}>
              <div style={{ maxWidth: '620px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span style={{
                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                    color: '#ffffff',
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '4px 12px',
                    borderRadius: '20px',
                    letterSpacing: '0.5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}>
                    <FiAward /> DEDICATED ACCOUNT MANAGER &amp; 99.9% SLA ACTIVE
                  </span>
                  <span style={{
                    background: 'rgba(255, 255, 255, 0.1)',
                    color: '#a5b4fc',
                    fontSize: '11px',
                    fontWeight: 600,
                    padding: '3px 8px',
                    borderRadius: '12px',
                  }}>
                    Priority VIP Queue
                  </span>
                </div>
                <h2 style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 6px', color: '#ffffff' }}>
                  Your Enterprise VIP Concierge
                </h2>
                <p style={{ margin: 0, fontSize: '13.5px', color: '#c7d2fe', lineHeight: 1.5 }}>
                  Your Enterprise scale account has direct access to a designated Customer Success Director with emergency phone/WhatsApp support and guaranteed 99.9% uptime SLA.
                </p>
              </div>

              <div style={{
                background: 'rgba(255, 255, 255, 0.08)',
                borderRadius: '14px',
                padding: '16px 22px',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
              }}>
                <div style={{
                  width: '46px',
                  height: '46px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #6366f1, #4338ca)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '18px',
                  fontWeight: 700,
                }}>
                  <FiShield />
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 800, color: '#ffffff' }}>Enterprise Priority Desk</div>
                  <div style={{ fontSize: '12px', color: '#a5b4fc' }}>Dedicated Onboarding &amp; SLA Support</div>
                  <div style={{ display: 'flex', gap: '12px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <a
                      href="/support"
                      style={{ color: '#4ade80', fontSize: '12px', fontWeight: 700, textDecoration: 'none' }}
                    >
                      Open Priority Ticket →
                    </a>
                    <a
                      href="mailto:support@radhix.com"
                      style={{ color: '#fbcfe8', fontSize: '12px', fontWeight: 600, textDecoration: 'none' }}
                    >
                      <FiMail /> support@radhix.com
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div style={{
              background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
              border: '1px solid #e2e8f0',
              borderRadius: '16px',
              padding: '18px 24px',
              marginBottom: '32px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: '42px', height: '42px', borderRadius: '12px', background: '#e0e7ff', color: '#4338ca', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>
                  <FiAward />
                </div>
                <div>
                  <div style={{ fontSize: '14.5px', fontWeight: 700, color: '#0f172a' }}>
                    {currentPlanSlug === 'pro' ? '⚡ 2-Hour Priority SLA Active' : 'Standard Community Support'}
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                    Switch to Enterprise Scale to receive a Dedicated Account Manager, 99.9% uptime SLA, and custom domain whitelabeling.
                  </div>
                </div>
              </div>
              {currentPlanSlug !== 'enterprise' && (
                <button
                  type="button"
                  onClick={() => handleUpgrade('enterprise')}
                  disabled={saving}
                  style={{
                    background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 18px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Unlock Enterprise Benefits →
                </button>
              )}
            </div>
          )}

          {/* PLANS SELECTION SECTION */}
          <div className="plans-section-title">
            <FiZap />
            <h2>Select or Upgrade Your Business Tier</h2>
            <p>Secure payment through Razorpay. Paid access starts only after payment verification.</p>
          </div>

          <div className="promo-apply-bar">
            <div className="promo-apply-inputs">
              <FiTag className="promo-icon" />
              <input
                type="text"
                placeholder="Have a promo code? (e.g. LAUNCH20)"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
              />
              <button type="button" className="btn btn-secondary" onClick={handleApplyCoupon}>
                Apply Code
              </button>
              {appliedCoupon && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                    setCouponMsg('');
                  }}
                >
                  Remove
                </button>
              )}
            </div>
            {couponMsg && <span className="promo-success-note">{couponMsg}</span>}
          </div>

          <div className="pricing-cards-grid">
            {plans.map((p) => {
              const isCurrent = currentPlanSlug === p.slug;
              const price = billingCycle === 'yearly' ? p.priceYearly : p.priceMonthly;
              const billingSuffix = billingCycle === 'yearly' ? '/year' : '/month';
              let finalDisplayPrice = price;
              if (appliedCoupon) {
                const rawDiscount = appliedCoupon.discountType === 'flat'
                  ? appliedCoupon.discountValue
                  : Math.round((price * Math.min(100, appliedCoupon.discountValue)) / 100);
                finalDisplayPrice = Math.max(1, price - rawDiscount);
              }

              return (
                <div
                  key={p.slug}
                  className={`plan-card ${p.isPopular ? 'popular' : ''} ${isCurrent ? 'current' : ''}`}
                >
                  {p.isPopular && <div className="popular-badge">RECOMMENDED FOR SAAS</div>}
                  {isCurrent && <div className="current-ribbon"><FiCheck /> CURRENT PLAN</div>}

                  <div className="plan-header">
                    <h3>{p.name}</h3>
                    <p className="plan-tagline">{p.tagline}</p>
                    <div className="plan-price-row">
                      <span className="currency">₹</span>
                      <span className="amount">{finalDisplayPrice.toLocaleString()}</span>
                      <span className="period">{billingSuffix}</span>
                    </div>
                    {appliedCoupon && finalDisplayPrice < price && (
                      <div style={{ fontSize: '12px', color: '#10b981', fontWeight: 700, marginTop: '4px' }}>
                        <span style={{ textDecoration: 'line-through', color: '#94a3b8', marginRight: '6px' }}>
                          ₹{price.toLocaleString()}
                        </span>
                        Code {appliedCoupon.code} applied!
                      </div>
                    )}
                  </div>

                  <div className="plan-features">
                    <div className="features-kicker">INCLUDED CAPABILITIES:</div>
                    {p.features?.map((f, idx) => (
                      <div key={idx} className="feature-row">
                        <FiCheck className="feat-check" />
                        <span>{f}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="plan-action-btn can-upgrade"
                    disabled={saving}
                    onClick={() => handleUpgrade(p.slug)}
                  >
                    {saving ? 'Opening checkout...' : isCurrent ? `Renew ${p.name}` : `Pay securely · ${p.name}`}
                  </button>
                </div>
              );
            })}
          </div>

          {/* SIDE-BY-SIDE PLAN COMPARISON MATRIX */}
          {plans.length > 0 && (
            <div className="company-billing-settings plan-compare-box" style={{ marginBottom: '28px' }}>
              <div className="settings-header" style={{ marginBottom: '14px' }}>
                <FiSliders className="settings-icon" />
                <div>
                  <h3>Side-by-Side Plan Capabilities Comparison</h3>
                  <p>Compare resource quotas, modules, and SaaS tools across all active plans.</p>
                </div>
              </div>
              <div className="tenants-table-wrapper">
                <table className="ep-table plan-compare-table">
                  <thead>
                    <tr>
                      <th>Capability / Resource</th>
                      {plans.map((pl) => (
                        <th key={pl.slug} className={pl.isPopular ? 'compare-popular-col' : ''}>
                          {pl.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      { label: 'Active Team Members Quota', render: (pl) => (pl.limits?.maxEmployees >= 10000 ? 'Unlimited' : `${pl.limits?.maxEmployees || 5} Users`) },
                      { label: 'Active Leads & Contacts', render: (pl) => (pl.limits?.maxLeads >= 1000000 ? 'Unlimited' : Number(pl.limits?.maxLeads || 1000).toLocaleString()) },
                      { label: 'Branch Hubs', render: (pl) => (pl.limits?.maxBranches >= 50 ? 'Up to 100 Hubs' : `${pl.limits?.maxBranches || 1} Branch`) },
                      { label: 'Workspace Storage', render: (pl) => `${pl.limits?.maxStorageGB || 5} GB` },
                      { label: 'Industry Suites Unlocked', render: (pl) => (pl.maxSuites >= 11 ? 'All 11 Suites' : `${pl.maxSuites || 1} Suite(s)`) },
                      { label: 'Daily Sales Tracker & Follow-ups', render: () => 'Included' },
                      { label: 'GST Invoices & UPI Dynamic QR', render: () => 'Included' },
                      { label: 'Custom Workspace SMTP & API Keys', render: () => 'Included' },
                      { label: 'Full JSON Workspace Export', render: () => 'Included' },
                      { label: 'Support & SLA Tier', render: (pl) => (pl.slug === 'enterprise' ? '99.9% SLA + VIP Desk' : pl.slug === 'pro' ? 'Priority Support' : 'Email Support') },
                    ].map((row) => (
                      <tr key={row.label}>
                        <td className="compare-row-label">{row.label}</td>
                        {plans.map((pl) => (
                          <td key={`${row.label}-${pl.slug}`} className={pl.isPopular ? 'compare-popular-col' : ''}>
                            {row.render(pl)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* COMPANY INVOICE & UPI SETTINGS */}
          <div className="company-billing-settings">
            <div className="settings-header">
              <FiCreditCard className="settings-icon" />
              <div>
                <h3>Invoice Branding & UPI Payment QR Configuration</h3>
                <p>
                  Configure your business UPI ID to display live QR codes on invoices, fee receipts,
                  and booking vouchers for instant payment collection.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveCompany} className="billing-form">
              <div className="form-row two-col">
                <div className="form-group">
                  <label>Organization / Trading Name</label>
                  <input
                    type="text"
                    value={companyForm.name}
                    onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Billing Email</label>
                  <input
                    type="email"
                    value={companyForm.email}
                    onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-row three-col">
                <div className="form-group highlight-upi">
                  <label>Merchant UPI ID (For Scan & Pay QR Code)</label>
                  <input
                    type="text"
                    placeholder="e.g. radhixtechnologies@okaxis or 9876543210@paytm"
                    value={companyForm.upiId}
                    onChange={(e) => setCompanyForm({ ...companyForm, upiId: e.target.value })}
                  />
                  <small>Invoices will automatically generate dynamic UPI QR codes with bill amount.</small>
                </div>
                <div className="form-group">
                  <label>UPI Payee Display Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Radhix Technologies"
                    value={companyForm.upiName}
                    onChange={(e) => setCompanyForm({ ...companyForm, upiName: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>GSTIN / Tax Registration Number</label>
                  <input
                    type="text"
                    placeholder="e.g. 29ABCDE1234F1Z5"
                    value={companyForm.gstin}
                    onChange={(e) => setCompanyForm({ ...companyForm, gstin: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>
                  Industry suites ({selectedSuites.length}/{subData?.plan?.maxSuites || 1} selected)
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                  {INDUSTRY_OPTIONS.filter(({ id }) => !['it-agency', 'general'].includes(id)).map((suite) => {
                    const checked = selectedSuites.includes(suite.id);
                    return (
                      <label key={suite.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={!checked && selectedSuites.length >= (subData?.plan?.maxSuites || 1)}
                          onChange={(event) => {
                            setSelectedSuites((current) => event.target.checked
                              ? [...current, suite.id]
                              : current.filter((id) => id !== suite.id));
                          }}
                        />
                        {suite.label}
                      </label>
                    );
                  })}
                </div>
                <small>Only selected suites included in your active plan can be opened.</small>
              </div>

              <div className="form-actions">
                <button type="submit" className="btn-save-settings" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Invoice & UPI Settings'}
                </button>
              </div>
            </form>
          </div>

          {/* BILLING HISTORY & GST SUBSCRIPTION INVOICES */}
          <div className="company-billing-settings" style={{ marginTop: '24px' }}>
            <div className="settings-header">
              <FiFileText className="settings-icon" />
              <div>
                <h3>Billing History &amp; GST Subscription Invoices</h3>
                <p>
                  Download official tax receipts with 18% GST breakdown for your verified subscription payments.
                </p>
              </div>
            </div>

            <div className="tenants-table-wrapper">
              <table className="ep-table tenants-table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Date</th>
                    <th>Plan &amp; Cycle</th>
                    <th>Amount</th>
                    <th>Payment / Order ID</th>
                    <th>Status</th>
                    <th>Receipt</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>
                        No subscription payments recorded yet.
                      </td>
                    </tr>
                  ) : (
                    payments.map((pay) => (
                      <tr key={pay._id}>
                        <td style={{ fontWeight: 700 }}>{pay.invoiceNumber}</td>
                        <td>{new Date(pay.paidAt || pay.createdAt).toLocaleDateString('en-IN')}</td>
                        <td>
                          <span className={`plan-chip ${pay.planSlug || 'starter'}`} style={{ marginRight: '6px' }}>
                            {pay.plan?.name || pay.planSlug?.toUpperCase()}
                          </span>
                          <small style={{ color: '#64748b', textTransform: 'capitalize' }}>({pay.billingCycle})</small>
                        </td>
                        <td style={{ fontWeight: 700 }}>₹{Number(pay.amount || 0).toLocaleString('en-IN')}</td>
                        <td style={{ fontSize: '12px', fontFamily: 'monospace' }}>
                          {pay.paymentId || pay.orderId}
                        </td>
                        <td>
                          <span className={`ep-status-badge status-${pay.status === 'paid' ? 'active' : 'pending'}`}>
                            {pay.status?.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn-action-view"
                            onClick={() => handleDownloadInvoice(pay)}
                            title="Download Subscription GST Invoice PDF"
                          >
                            <FiDownload /> PDF Invoice
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL: ONBOARD NEW BUSINESS CLIENT */}
      {showOnboardModal && (
        <div className="onboard-modal-overlay" onClick={() => setShowOnboardModal(false)}>
          <div className="onboard-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="onboard-modal-header">
              <div>
                <h3>➕ Onboard New Business Client</h3>
                <p>Create dedicated company database, Admin login, and assign subscription plan.</p>
              </div>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setShowOnboardModal(false)}
              >
                ✕
              </button>
            </div>

            {newTenantCreds ? (
              <div className="onboard-success-view">
                <div className="success-icon-badge">🎉</div>
                <h4>Business Successfully Onboarded!</h4>
                <p>Login credentials have been generated. You can now send them to the client:</p>

                <div className="credentials-box">
                  <div className="cred-row">
                    <span className="c-label">🏢 Company:</span>
                    <span className="c-value">{newTenantCreds.companyName}</span>
                  </div>
                  <div className="cred-row">
                    <span className="c-label">🌐 Login URL:</span>
                    <span className="c-value highlight">{window.location.origin}/login</span>
                  </div>
                  <div className="cred-row">
                    <span className="c-label">📧 Admin Email:</span>
                    <span className="c-value">{newTenantCreds.email}</span>
                  </div>
                  <div className="cred-row">
                    <span className="c-label">🔑 Initial Password:</span>
                    <span className="c-value password">{newTenantCreds.password}</span>
                  </div>
                </div>

                <div className="cred-actions">
                  <button type="button" className="btn btn-secondary" onClick={copyCredentialsText}>
                    <FiCopy /> {copied ? 'Copied to Clipboard!' : 'Copy Login Details'}
                  </button>
                  <a
                    href={`https://api.whatsapp.com/send?text=${encodeURIComponent(
                      `Hello! Your ${newTenantCreds.companyName} CRM portal is ready.\n\n🌐 Login URL: ${window.location.origin}/login\n📧 Email: ${newTenantCreds.email}\n🔑 Password: ${newTenantCreds.password}\n\nPlease login and start managing your leads and team.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-success"
                  >
                    <FiSend /> Send on WhatsApp
                  </a>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setShowOnboardModal(false);
                      setNewTenantCreds(null);
                    }}
                  >
                    Done & Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleOnboardSubmit} className="onboard-form">
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Company / Organization Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Apex Realty Developers"
                      value={onboardForm.companyName}
                      onChange={(e) => setOnboardForm({ ...onboardForm, companyName: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Industry Suite *</label>
                    <select
                      value={onboardForm.industry}
                      onChange={(e) => setOnboardForm({ ...onboardForm, industry: e.target.value })}
                      required
                    >
                      {INDUSTRY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Business Owner Full Name *</label>
                    <input
                      type="text"
                      placeholder="e.g. Rajesh Sharma"
                      value={onboardForm.ownerName}
                      onChange={(e) => setOnboardForm({ ...onboardForm, ownerName: e.target.value })}
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Business Owner Email (Login ID) *</label>
                    <input
                      type="email"
                      placeholder="e.g. rajesh@apexrealty.com"
                      value={onboardForm.ownerEmail}
                      onChange={(e) => setOnboardForm({ ...onboardForm, ownerEmail: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Phone / WhatsApp Number</label>
                    <input
                      type="text"
                      placeholder="e.g. +91 98765 43210"
                      value={onboardForm.ownerPhone}
                      onChange={(e) => setOnboardForm({ ...onboardForm, ownerPhone: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Initial Password</label>
                    <input
                      type="text"
                      value={onboardForm.password}
                      onChange={(e) => setOnboardForm({ ...onboardForm, password: e.target.value })}
                      required
                    />
                    <small>Client can change this password after their first login.</small>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Subscription Plan Tier</label>
                    <select
                      value={onboardForm.planSlug}
                      onChange={(e) => setOnboardForm({ ...onboardForm, planSlug: e.target.value })}
                    >
                      <option value="starter">Starter Plan (Up to 5 Users)</option>
                      <option value="pro">Professional Suite (Up to 25 Users)</option>
                      <option value="enterprise">Enterprise Tier (Unlimited)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Subscription Validity</label>
                    <select
                      value={onboardForm.durationMonths}
                      onChange={(e) => setOnboardForm({ ...onboardForm, durationMonths: e.target.value })}
                    >
                      <option value="1">1 Month</option>
                      <option value="3">3 Months</option>
                      <option value="6">6 Months</option>
                      <option value="12">1 Year (12 Months)</option>
                      <option value="24">2 Years (24 Months)</option>
                    </select>
                  </div>
                </div>

                <div className="modal-actions-bar">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowOnboardModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? 'Creating Account...' : 'Create Account & Generate Login'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
      {/* 360° BUSINESS PROFILE & OVERVIEW DRAWER */}
      {selectedTenantId && createPortal(
        <div className="drawer-backdrop" onClick={() => setSelectedTenantId(null)}>
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
            {/* Drawer Header */}
            <div className="drawer-header">
              <div className="drawer-title-area">
                <div className="drawer-logo-box">
                  {tenantDetails?.company?.branding?.logo ? (
                    <img src={tenantDetails.company.branding.logo} alt={tenantDetails.company.name} />
                  ) : (
                    tenantDetails?.company?.name?.slice(0, 2).toUpperCase() || 'CO'
                  )}
                </div>
                <div className="drawer-company-info">
                  <h2>{tenantDetails?.company?.name || 'Loading Business...'}</h2>
                  <div className="drawer-badges">
                    <span className="badge-ind">
                      {tenantDetails?.company?.industry?.replace(/-/g, ' ').toUpperCase() || 'GENERAL'}
                    </span>
                    <span className="badge-plan">
                      {tenantDetails?.company?.subscription?.planSlug?.toUpperCase() || 'PRO'}
                    </span>
                    <span
                      className={
                        tenantDetails?.company?.subscription?.status === 'active'
                          ? 'badge-status-active'
                          : tenantDetails?.company?.subscription?.status === 'trial'
                            ? 'badge-plan'
                            : 'badge-status-expired'
                      }
                    >
                      {tenantDetails?.company?.subscription?.status?.toUpperCase() || 'ACTIVE'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="drawer-actions-right">
                <button
                  type="button"
                  className="btn-drawer-impersonate"
                  title="Switch session and login as this business owner"
                  onClick={() => handleImpersonate(selectedTenantId, tenantDetails?.company?.name)}
                >
                  <FiLogIn /> Login As Tenant
                </button>
                <button
                  type="button"
                  className="btn-drawer-close"
                  onClick={() => setSelectedTenantId(null)}
                  title="Close Drawer"
                >
                  <FiX />
                </button>
              </div>
            </div>

            {/* Drawer Tabs Nav */}
            <div className="drawer-tabs-nav">
              <button
                type="button"
                className={`drawer-tab-btn ${detailsTab === 'overview' ? 'active' : ''}`}
                onClick={() => setDetailsTab('overview')}
              >
                <FiActivity /> 360° Live Metrics
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${detailsTab === 'subscription' ? 'active' : ''}`}
                onClick={() => setDetailsTab('subscription')}
              >
                <FiCreditCard /> Subscription &amp; Quotas
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${detailsTab === 'profile' ? 'active' : ''}`}
                onClick={() => setDetailsTab('profile')}
              >
                <FiBriefcase /> Company &amp; UPI Info
              </button>
              <button
                type="button"
                className={`drawer-tab-btn ${detailsTab === 'team' ? 'active' : ''}`}
                onClick={() => setDetailsTab('team')}
              >
                <FiUsers /> Team &amp; Accounts ({tenantDetails?.users?.length || 0})
              </button>
            </div>

            {/* Drawer Body */}
            <div className="drawer-body">
              {loadingDetails ? (
                <div style={{ textAlign: 'center', padding: '60px 0', color: '#64748b' }}>
                  <Loader />
                  <p style={{ marginTop: 12 }}>Fetching live 360° business analytics &amp; usage...</p>
                </div>
              ) : (
                <>
                  {/* TAB 1: OVERVIEW & LIVE METRICS */}
                  {detailsTab === 'overview' && (
                    <div>
                      {/* Subscription Health Banner */}
                      <div className="health-countdown-box">
                        <div className="health-left">
                          <h4>Subscription Validity Status</h4>
                          <div className="health-days">
                            {tenantDetails?.daysRemaining || 0} Days Remaining
                          </div>
                          <p>
                            Renews / Expires on:{' '}
                            <strong>
                              {tenantDetails?.company?.subscription?.currentPeriodEnd
                                ? new Date(tenantDetails.company.subscription.currentPeriodEnd).toLocaleDateString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    year: 'numeric',
                                  })
                                : 'Active'}
                            </strong>{' '}
                            ({tenantDetails?.company?.subscription?.billingCycle || 'yearly'} cycle)
                          </p>
                        </div>
                        <div className="health-actions">
                          <button
                            type="button"
                            className="btn-quick-ext"
                            onClick={() => handleExtendDays(selectedTenantId, 30)}
                          >
                            +30 Days
                          </button>
                          <button
                            type="button"
                            className="btn-quick-ext"
                            onClick={() => handleExtendDays(selectedTenantId, 90)}
                          >
                            +90 Days
                          </button>
                          <button
                            type="button"
                            className="btn-quick-ext"
                            onClick={() => handleExtendDays(selectedTenantId, 365)}
                          >
                            +1 Year
                          </button>
                        </div>
                      </div>

                      {/* 4 Core Metrics Cards */}
                      <div className="metrics-360-grid">
                        <div className="metric-card-360">
                          <div className="metric-icon-wrap staff">
                            <FiUsers />
                          </div>
                          <div className="metric-info">
                            <div className="m-title">Team Members</div>
                            <h3>{tenantDetails?.metrics?.employeesCount || 0}</h3>
                            <div className="m-sub">Active registered staff</div>
                          </div>
                        </div>

                        <div className="metric-card-360">
                          <div className="metric-icon-wrap leads">
                            <FiTrendingUp />
                          </div>
                          <div className="metric-info">
                            <div className="m-title">Active Leads</div>
                            <h3>{tenantDetails?.metrics?.leadsCount || 0}</h3>
                            <div className="m-sub">In sales funnel</div>
                          </div>
                        </div>

                        <div className="metric-card-360">
                          <div className="metric-icon-wrap deals">
                            <FiDollarSign />
                          </div>
                          <div className="metric-info">
                            <div className="m-title">Deals &amp; Pipeline</div>
                            <h3>
                              ₹{(tenantDetails?.metrics?.totalDealValue || 0).toLocaleString()}
                            </h3>
                            <div className="m-sub">
                              {tenantDetails?.metrics?.dealsCount || 0} Deals ({tenantDetails?.metrics?.wonDealsCount || 0} Won)
                            </div>
                          </div>
                        </div>

                        <div className="metric-card-360">
                          <div className="metric-icon-wrap revenue">
                            <FiCreditCard />
                          </div>
                          <div className="metric-info">
                            <div className="m-title">Paid Revenue</div>
                            <h3>
                              ₹{(tenantDetails?.metrics?.totalRevenue || 0).toLocaleString()}
                            </h3>
                            <div className="m-sub">
                              {tenantDetails?.metrics?.invoicesCount || 0} Invoices ({tenantDetails?.metrics?.pendingInvoicesCount || 0} Pending)
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Industry Specific Spotlight Card */}
                      {tenantDetails?.company?.industry === 'real-estate' && (
                        <div className="spotlight-card">
                          <div className="spotlight-header">
                            <h4>🏢 Real Estate Portfolio Overview</h4>
                            <span className="badge-ind">Industry Highlights</span>
                          </div>
                          <div className="spotlight-chips-grid">
                            <div className="spotlight-item">
                              <div className="s-label">Properties Listed</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.propertiesCount || 0}
                              </div>
                            </div>
                            <div className="spotlight-item">
                              <div className="s-label">Site Visits Scheduled</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.siteVisitsCount || 0}
                              </div>
                            </div>
                            <div className="spotlight-item">
                              <div className="s-label">Bookings Confirmed</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.bookingsCount || 0}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {tenantDetails?.company?.industry === 'institute' && (
                        <div className="spotlight-card">
                          <div className="spotlight-header">
                            <h4>🎓 Education &amp; Admissions Overview</h4>
                            <span className="badge-ind">Industry Highlights</span>
                          </div>
                          <div className="spotlight-chips-grid">
                            <div className="spotlight-item">
                              <div className="s-label">Students Enrolled</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.studentsCount || 0}
                              </div>
                            </div>
                            <div className="spotlight-item">
                              <div className="s-label">Courses Offered</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.coursesCount || 0}
                              </div>
                            </div>
                            <div className="spotlight-item">
                              <div className="s-label">Active Batches</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.batchesCount || 0}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {tenantDetails?.company?.industry === 'healthcare' && (
                        <div className="spotlight-card">
                          <div className="spotlight-header">
                            <h4>🏥 Clinic &amp; Patients Overview</h4>
                            <span className="badge-ind">Industry Highlights</span>
                          </div>
                          <div className="spotlight-chips-grid">
                            <div className="spotlight-item">
                              <div className="s-label">Registered Patients</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.patientsCount || 0}
                              </div>
                            </div>
                            <div className="spotlight-item">
                              <div className="s-label">Appointments</div>
                              <div className="s-value">
                                {tenantDetails?.metrics?.appointmentsCount || 0}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Owner Details Box */}
                      <div className="owner-card-box">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
                          <h4 style={{ margin: 0 }}>Business Owner &amp; Key Contact</h4>
                          <button
                            type="button"
                            className="btn-action-key"
                            style={{ width: 'auto', padding: '4px 10px', fontSize: 11.5 }}
                            onClick={() => {
                              setResetPwdTenant(tenantDetails.company);
                              setNewPasswordVal('Welcome@2026');
                              setResetSuccessCreds(null);
                            }}
                          >
                            <FiKey /> Reset Password
                          </button>
                        </div>
                        <div className="owner-details-grid">
                          <div className="owner-detail-item">
                            <div className="o-label">Owner Name</div>
                            <div className="o-val">{tenantDetails?.owner?.name || 'N/A'}</div>
                          </div>
                          <div className="owner-detail-item">
                            <div className="o-label">Primary Login Email</div>
                            <div className="o-val">{tenantDetails?.owner?.email || 'N/A'}</div>
                          </div>
                          <div className="owner-detail-item">
                            <div className="o-label">Phone / WhatsApp</div>
                            <div className="o-val">{tenantDetails?.company?.phone || 'N/A'}</div>
                          </div>
                          <div className="owner-detail-item">
                            <div className="o-label">Onboarding Date</div>
                            <div className="o-val">
                              {tenantDetails?.company?.createdAt
                                ? new Date(tenantDetails.company.createdAt).toLocaleDateString()
                                : 'N/A'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* TAB 2: SUBSCRIPTION & QUOTAS MANAGEMENT */}
                  {detailsTab === 'subscription' && (
                    <form onSubmit={handleSaveSubscriptionChanges} className="ep-form">
                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Subscription Tier / Plan</label>
                          <select
                            value={editSubForm.planSlug}
                            onChange={(e) => setEditSubForm({ ...editSubForm, planSlug: e.target.value })}
                          >
                            {Array.isArray(managePlans) && managePlans.length > 0 ? (
                              managePlans.map((p) => (
                                <option key={p._id || p.slug} value={p.slug}>
                                  {p.name} (₹{Number(p.priceMonthly ?? p.price?.monthly ?? p.monthlyPrice ?? 0).toLocaleString('en-IN')}/mo)
                                </option>
                              ))
                            ) : (
                              <>
                                <option value="starter">Starter Plan (₹999/mo)</option>
                                <option value="pro">Professional Suite (₹2,999/mo)</option>
                                <option value="enterprise">Enterprise Cloud (₹7,999/mo)</option>
                              </>
                            )}
                          </select>
                        </div>

                        <div className="form-group">
                          <label>Account Status</label>
                          <select
                            value={editSubForm.status}
                            onChange={(e) => setEditSubForm({ ...editSubForm, status: e.target.value })}
                          >
                            <option value="active">Active (Full Access)</option>
                            <option value="trial">Free Trial (14 Days)</option>
                            <option value="past_due">Past Due</option>
                            <option value="expired">Expired</option>
                            <option value="canceled">Canceled (Suspended)</option>
                          </select>
                        </div>
                      </div>

                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Extend Subscription Validity</label>
                          <select
                            value={editSubForm.extendDays}
                            onChange={(e) => setEditSubForm({ ...editSubForm, extendDays: e.target.value, ...(e.target.value ? { expiryDate: '' } : {}) })}
                          >
                            <option value="">-- Quick Extend Days --</option>
                            <option value="30">+30 Days (1 Month)</option>
                            <option value="90">+90 Days (1 Quarter)</option>
                            <option value="180">+180 Days (Half Year)</option>
                            <option value="365">+365 Days (1 Full Year)</option>
                            <option value="730">+730 Days (2 Years)</option>
                          </select>
                        </div>

                        <div className="form-group">
                          <label>Or Set Specific Expiry Date</label>
                          <input
                            type="date"
                            value={editSubForm.expiryDate}
                            onChange={(e) => setEditSubForm({ ...editSubForm, expiryDate: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="form-group" style={{ marginTop: 14 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
                          <label style={{ margin: 0 }}>
                            Allowed Industry Suites (Visible to Employees)
                          </label>
                          <button
                            type="button"
                            className="btn-secondary"
                            style={{ padding: '4px 10px', fontSize: 12 }}
                            onClick={() => setEditSubForm((prev) => ({ ...prev, allowedSuites: [] }))}
                          >
                            Clear All (General CRM Only)
                          </button>
                        </div>
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                            gap: 8,
                            padding: 12,
                            borderRadius: 10,
                            border: '1px solid var(--border, #e2e8f0)',
                            background: 'var(--bg-subtle, #f8fafc)',
                          }}
                        >
                          {INDUSTRY_OPTIONS.filter(({ id }) => !['it-agency', 'general'].includes(id)).map((suite) => {
                            const selectedList = Array.isArray(editSubForm.allowedSuites)
                              ? editSubForm.allowedSuites.filter((s) => s && s !== 'all')
                              : [];
                            const checked = selectedList.includes(suite.id);
                            return (
                              <label
                                key={suite.id}
                                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(event) => {
                                    setEditSubForm((prev) => {
                                      const current = Array.isArray(prev.allowedSuites)
                                        ? prev.allowedSuites.filter((s) => s && s !== 'all')
                                        : [];
                                      const next = event.target.checked
                                        ? [...new Set([...current, suite.id])]
                                        : current.filter((item) => item !== suite.id);
                                      return { ...prev, allowedSuites: next };
                                    });
                                  }}
                                />
                                <span>{suite.label}</span>
                              </label>
                            );
                          })}
                        </div>
                        <small style={{ color: '#64748b', display: 'block', marginTop: 6 }}>
                          {Array.isArray(editSubForm.allowedSuites) && editSubForm.allowedSuites.filter((s) => s && s !== 'all').length === 0
                            ? 'No industry vertical enabled — employees will only see Core Sales CRM / HRM / Finance / Operations.'
                            : `Enabled: ${editSubForm.allowedSuites.filter((s) => s && s !== 'all').join(', ')}`}
                        </small>
                      </div>

                      <div className="modal-actions-bar">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setSelectedTenantId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={saving}
                        >
                          <FiCheck /> {saving ? 'Saving Changes...' : 'Save Subscription Changes'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 3: BUSINESS PROFILE & UPI INFO */}
                  {detailsTab === 'profile' && (
                    <form onSubmit={handleSaveProfileChanges} className="ep-form">
                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Company Legal / Trade Name</label>
                          <input
                            type="text"
                            value={editProfileForm.name}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, name: e.target.value })}
                            required
                          />
                        </div>

                        <div className="form-group">
                          <label>Industry Vertical Suite</label>
                          <select
                            value={editProfileForm.industry}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, industry: e.target.value })}
                          >
                            {INDUSTRY_OPTIONS.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Company Contact Email</label>
                          <input
                            type="email"
                            value={editProfileForm.email}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, email: e.target.value })}
                            required
                          />
                        </div>

                        <div className="form-group">
                          <label>Contact Phone / WhatsApp</label>
                          <input
                            type="tel"
                            value={editProfileForm.phone}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, phone: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Merchant UPI ID (For Auto QR Invoices)</label>
                          <input
                            type="text"
                            placeholder="e.g. merchant@upi or yourname@okhdfcbank"
                            value={editProfileForm.upiId}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, upiId: e.target.value })}
                          />
                        </div>

                        <div className="form-group">
                          <label>UPI Beneficiary Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Apex Real Estate Pvt Ltd"
                            value={editProfileForm.upiName}
                            onChange={(e) => setEditProfileForm({ ...editProfileForm, upiName: e.target.value })}
                          />
                        </div>
                      </div>

                      <div className="form-group">
                        <label>GSTIN Tax Number (Optional)</label>
                        <input
                          type="text"
                          placeholder="e.g. 07AAAAA0000A1Z5"
                          value={editProfileForm.gstin}
                          onChange={(e) => setEditProfileForm({ ...editProfileForm, gstin: e.target.value })}
                        />
                      </div>

                      <div className="modal-actions-bar">
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => setSelectedTenantId(null)}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          className="btn-primary"
                          disabled={saving}
                        >
                          <FiCheck /> {saving ? 'Saving Profile...' : 'Save Business Profile'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* TAB 4: TEAM & USER ACCOUNTS */}
                  {detailsTab === 'team' && (
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
                        <h4 style={{ margin: 0 }}>Registered User Logins for {tenantDetails?.company?.name}</h4>
                        <span style={{ fontSize: 12, color: '#64748b' }}>
                          Total: {tenantDetails?.users?.length || 0} users
                        </span>
                      </div>
                      <table className="users-subtable">
                        <thead>
                          <tr>
                            <th>User Name</th>
                            <th>Email Address</th>
                            <th>System Role</th>
                            <th>Account Status</th>
                            <th>Created Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {tenantDetails?.users?.map((u) => (
                            <tr key={u._id}>
                              <td style={{ fontWeight: 600 }}>{u.name}</td>
                              <td>{u.email}</td>
                              <td>
                                <span className="badge-ind">
                                  {typeof u.role === 'object' ? u.role?.name || u.role?.slug : u.role}
                                </span>
                              </td>
                              <td>
                                <span className={`ep-status-badge status-${u.isActive ? 'active' : 'pending'}`}>
                                  {u.isActive ? 'Active' : 'Deactivated'}
                                </span>
                              </td>
                              <td style={{ fontSize: 11.5, color: '#64748b' }}>
                                {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* RESET PASSWORD MODAL */}
      {resetPwdTenant && (
        <div className="onboard-modal-overlay" onClick={() => setResetPwdTenant(null)}>
          <div className="onboard-modal-box" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="onboard-modal-header">
              <div>
                <h3>🔑 Reset Admin Password</h3>
                <p>Company: <strong>{resetPwdTenant.name}</strong> ({resetPwdTenant.owner?.email || resetPwdTenant.email})</p>
              </div>
              <button
                type="button"
                className="close-modal-btn"
                onClick={() => setResetPwdTenant(null)}
              >
                <FiX />
              </button>
            </div>

            {resetSuccessCreds ? (
              <div className="onboard-success-view">
                <div className="success-icon-badge">✅</div>
                <h4>Password Reset Successfully!</h4>
                <p>New credentials are now active. Share them with the business owner:</p>

                <div className="credentials-box">
                  <div className="cred-row">
                    <span className="c-label">Login Email:</span>
                    <span className="c-value highlight">{resetSuccessCreds.email}</span>
                  </div>
                  <div className="cred-row">
                    <span className="c-label">New Password:</span>
                    <span className="c-value password">{resetSuccessCreds.password}</span>
                  </div>
                </div>

                <div className="cred-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      navigator.clipboard.writeText(`Login Email: ${resetSuccessCreds.email}\nPassword: ${resetSuccessCreds.password}`);
                      setNotice('Credentials copied to clipboard!');
                      setTimeout(() => setNotice(''), 3000);
                    }}
                  >
                    <FiCopy /> Copy Credentials
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setResetPwdTenant(null)}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleResetPasswordSubmit} className="ep-form">
                <div className="form-group">
                  <label>Enter New Password for Admin</label>
                  <input
                    type="text"
                    value={newPasswordVal}
                    onChange={(e) => setNewPasswordVal(e.target.value)}
                    required
                    minLength={6}
                  />
                  <small style={{ color: '#64748b', fontSize: 11.5, marginTop: 4, display: 'block' }}>
                    Tip: Use at least 8 characters. Business owner will be able to login immediately with this.
                  </small>
                </div>

                <div className="modal-actions-bar">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setResetPwdTenant(null)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
                  >
                    <FiKey /> {saving ? 'Resetting...' : 'Update Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL: SUPERADMIN CREATE / EDIT PLAN */}
      {showPlanModal && (
        <div className="onboard-modal-overlay" onClick={() => setShowPlanModal(false)}>
          <div className="onboard-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="onboard-modal-header">
              <div>
                <h3>{editingPlanId ? 'Edit SaaS Subscription Plan' : 'Create Custom SaaS Plan'}</h3>
                <p>Configure pricing, limits, and bullet features synced across CRM &amp; billing.</p>
              </div>
              <button type="button" className="close-modal-btn" onClick={() => setShowPlanModal(false)}>
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="ep-form">
              <div className="form-row two-col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label>Plan Name *</label>
                  <input
                    type="text"
                    required
                    value={planForm.name}
                    onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Plan Slug {editingPlanId ? '(Locked)' : '*'}</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingPlanId)}
                    placeholder="e.g. growth"
                    value={planForm.slug}
                    onChange={(e) => setPlanForm({ ...planForm, slug: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '10px' }}>
                <label>Tagline</label>
                <input
                  type="text"
                  value={planForm.tagline}
                  onChange={(e) => setPlanForm({ ...planForm, tagline: e.target.value })}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '12px', marginTop: '10px' }}>
                <div className="form-group">
                  <label>Monthly Price (INR)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={planForm.priceMonthly}
                    onChange={(e) => setPlanForm({ ...planForm, priceMonthly: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Yearly Price (INR)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={planForm.priceYearly}
                    onChange={(e) => setPlanForm({ ...planForm, priceYearly: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginTop: '10px' }}>
                <div className="form-group">
                  <label>Max Employees</label>
                  <input
                    type="number"
                    min="1"
                    value={planForm.maxEmployees}
                    onChange={(e) => setPlanForm({ ...planForm, maxEmployees: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Max Leads</label>
                  <input
                    type="number"
                    min="10"
                    value={planForm.maxLeads}
                    onChange={(e) => setPlanForm({ ...planForm, maxLeads: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Max Branches</label>
                  <input
                    type="number"
                    min="1"
                    value={planForm.maxBranches}
                    onChange={(e) => setPlanForm({ ...planForm, maxBranches: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                <div className="form-group">
                  <label>Storage Limit (GB)</label>
                  <input
                    type="number"
                    min="1"
                    value={planForm.maxStorageGB}
                    onChange={(e) => setPlanForm({ ...planForm, maxStorageGB: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Industry Suites (1-11)</label>
                  <input
                    type="number"
                    min="1"
                    max="11"
                    value={planForm.maxSuites}
                    onChange={(e) => setPlanForm({ ...planForm, maxSuites: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '10px' }}>
                <label>Feature Bullets (one per line)</label>
                <textarea
                  rows="4"
                  value={planForm.featuresText}
                  onChange={(e) => setPlanForm({ ...planForm, featuresText: e.target.value })}
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid var(--border, #cbd5e1)' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '20px', marginTop: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={planForm.isPopular}
                    onChange={(e) => setPlanForm({ ...planForm, isPopular: e.target.checked })}
                  />
                  Mark as Popular
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
                  <input
                    type="checkbox"
                    checked={planForm.isActive}
                    onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
                  />
                  Visible in Pricing Catalog
                </label>
              </div>

              <div className="modal-actions-bar">
                <button type="button" className="btn btn-secondary" onClick={() => setShowPlanModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: SUPERADMIN CREATE PROMO COUPON */}
      {showCouponModal && (
        <div className="onboard-modal-overlay" onClick={() => setShowCouponModal(false)}>
          <div className="onboard-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="onboard-modal-header">
              <div>
                <h3>Create Promo Coupon Code</h3>
                <p>Customers can apply this code before Razorpay checkout.</p>
              </div>
              <button type="button" className="close-modal-btn" onClick={() => setShowCouponModal(false)}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCoupon} className="ep-form">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div className="form-group">
                  <label>Promo Code *</label>
                  <input
                    type="text"
                    required
                    placeholder="LAUNCH20"
                    value={couponForm.code}
                    onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                  />
                </div>
                <div className="form-group">
                  <label>Discount Type</label>
                  <select
                    value={couponForm.discountType}
                    onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Amount (₹)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                <div className="form-group">
                  <label>Discount Value *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={couponForm.discountValue}
                    onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Max Discount Cap (₹, 0 = none)</label>
                  <input
                    type="number"
                    min="0"
                    value={couponForm.maxDiscountAmount}
                    onChange={(e) => setCouponForm({ ...couponForm, maxDiscountAmount: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '10px' }}>
                <div className="form-group">
                  <label>Max Redemptions (0 = unlimited)</label>
                  <input
                    type="number"
                    min="0"
                    value={couponForm.maxUses}
                    onChange={(e) => setCouponForm({ ...couponForm, maxUses: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Valid Until (Optional)</label>
                  <input
                    type="date"
                    value={couponForm.validUntil}
                    onChange={(e) => setCouponForm({ ...couponForm, validUntil: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '10px' }}>
                <label>Campaign Note</label>
                <input
                  type="text"
                  placeholder="New Year Launch Offer"
                  value={couponForm.description}
                  onChange={(e) => setCouponForm({ ...couponForm, description: e.target.value })}
                />
              </div>

              <div className="modal-actions-bar">
                <button type="button" className="btn btn-secondary" onClick={() => setShowCouponModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Creating...' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MySubscription;
