import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import {
  FiCheck,
  FiBriefcase,
  FiUser,
  FiMail,
  FiPhone,
  FiLock,
  FiArrowRight,
  FiShield,
  FiLayers,
} from 'react-icons/fi';
import { MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import './Signup.css';

const INDUSTRIES = [
  { id: 'real-estate', label: 'Real Estate & Properties' },
  { id: 'institute', label: 'Coaching & Educational Institute' },
  { id: 'healthcare', label: 'Healthcare, Clinic & Hospital' },
  { id: 'retail', label: 'Retail & E-Commerce' },
  { id: 'gym', label: 'Gym & Fitness Center' },
  { id: 'salon', label: 'Salon & Spa Management' },
  { id: 'automotive', label: 'Automotive & Workshop' },
  { id: 'construction', label: 'Construction & Infrastructure' },
  { id: 'manufacturing', label: 'Manufacturing & Factory' },
  { id: 'restaurant', label: 'Restaurant & Hospitality' },
  { id: 'travel', label: 'Travel & Tourism Agency' },
  { id: 'general', label: 'General B2B / Service Business' },
];

const PLANS = [
  { slug: 'starter', name: 'Starter Plan', price: '₹999/mo' },
  { slug: 'pro', name: 'Professional Suite', price: '₹2,999/mo' },
  { slug: 'enterprise', name: 'Enterprise Scale', price: '₹7,999/mo' },
];

const Signup = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { signupWorkspace } = useAuth();

  const initialPlan = useMemo(() => {
    const q = (searchParams.get('plan') || '').toLowerCase();
    return ['starter', 'pro', 'enterprise'].includes(q) ? q : 'pro';
  }, [searchParams]);

  const initialCycle = useMemo(() => {
    return searchParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly';
  }, [searchParams]);

  const initialIndustry = useMemo(() => {
    const q = (searchParams.get('industry') || '').toLowerCase();
    return INDUSTRIES.some((item) => item.id === q) ? q : 'general';
  }, [searchParams]);

  const referralCode = useMemo(() => {
    const ref = (searchParams.get('ref') || '').trim().toUpperCase();
    return /^[A-Z0-9_-]{4,24}$/.test(ref) ? ref : '';
  }, [searchParams]);

  useEffect(() => {
    if (!referralCode) return;
    api.get(`/referrals/public/track/${encodeURIComponent(referralCode)}`).catch(() => {});
  }, [referralCode]);

  const [form, setForm] = useState({
    companyName: '',
    ownerName: '',
    email: '',
    phone: '',
    industry: initialIndustry,
    planSlug: initialPlan,
    billingCycle: initialCycle,
    password: '',
    seedSampleData: true,
    otp: '',
    referralCode,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [otpRequiredStep, setOtpRequiredStep] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === 'checkbox' ? checked : value }));
    if (name === 'email') {
      setOtpRequiredStep(false);
      setOtpNotice('');
    }
    if (error) setError('');
  };

  const handleResendOtp = async () => {
    setError('');
    setOtpNotice('');
    setSendingOtp(true);
    try {
      const otpRes = await authService.sendSignupOtp({
        email: form.email,
        companyName: form.companyName,
      });
      if (otpRes?.requiresOtp) {
        setOtpNotice(otpRes.message || 'Verification code resent to your email.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resend verification code.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (!otpRequiredStep) {
        const otpRes = await authService.sendSignupOtp({
          email: form.email,
          companyName: form.companyName,
        });
        if (otpRes?.requiresOtp) {
          setOtpRequiredStep(true);
          setOtpNotice(otpRes.message || 'Enter the 6-digit verification code sent to your email.');
          setSubmitting(false);
          return;
        }
      }

      const res = await signupWorkspace(form);
      if (res?.success) {
        navigate('/dashboard', { replace: true });
      } else {
        setError(res?.message || 'Unable to create workspace. Please verify your details.');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Signup failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="saas-signup-shell">
      <div className="saas-signup-container">
        <div className="saas-signup-hero">
          <div className="saas-signup-brand">
            <img src="/radhix-logo.png" alt="Radhix CRM" />
            <span className="saas-trial-pill">14-Day Free Trial · No Card Required</span>
          </div>

          <h1>Launch your complete Business CRM in 30 seconds</h1>
          <p>
            Manage Leads, Daily Sales Activity, Follow-ups, Quotations, GST Invoices,
            HRM, Payroll, and 11 Industry Suites from one isolated multi-tenant workspace.
          </p>

          <ul className="saas-signup-highlights">
            <li>
              <FiCheck /> Dedicated isolated workspace &amp; custom branding
            </li>
            <li>
              <FiCheck /> Automatic default Sales Pipeline &amp; Lead Capture Forms
            </li>
            <li>
              <FiCheck /> Razorpay billing, role permissions &amp; 2FA security
            </li>
            <li>
              <FiCheck /> Upgrade, switch plans, or cancel anytime
            </li>
          </ul>

          <div className="saas-security-note">
            <FiShield />
            <span>256-bit TLS &amp; tenant-scoped database isolation enabled by default</span>
          </div>
        </div>

        <div className="saas-signup-card">
          <div className="saas-card-head">
            <h2>Create Your SaaS Workspace</h2>
            <p>Start your 14-day trial right away</p>
          </div>

          {error && (
            <div className="saas-signup-alert" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="saas-signup-form">
            <div className="saas-form-row">
              <div className="saas-field">
                <label htmlFor="signup-company">Company / Business Name *</label>
                <div className="saas-input-wrap">
                  <FiBriefcase />
                  <input
                    id="signup-company"
                    name="companyName"
                    type="text"
                    required
                    placeholder="e.g. Apex Realty Pvt Ltd"
                    value={form.companyName}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="saas-field">
                <label htmlFor="signup-owner">Your Full Name *</label>
                <div className="saas-input-wrap">
                  <FiUser />
                  <input
                    id="signup-owner"
                    name="ownerName"
                    type="text"
                    required
                    placeholder="e.g. Rahul Verma"
                    value={form.ownerName}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            <div className="saas-form-row">
              <div className="saas-field">
                <label htmlFor="signup-email">Work Email *</label>
                <div className="saas-input-wrap">
                  <FiMail />
                  <input
                    id="signup-email"
                    name="email"
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={form.email}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="saas-field">
                <label htmlFor="signup-phone">Phone / WhatsApp</label>
                <div className="saas-input-wrap">
                  <FiPhone />
                  <input
                    id="signup-phone"
                    name="phone"
                    type="tel"
                    placeholder="+91 98XXXXXXXX"
                    value={form.phone}
                    onChange={handleChange}
                  />
                </div>
              </div>
            </div>

            <div className="saas-form-row">
              <div className="saas-field">
                <label htmlFor="signup-industry">Primary Industry Suite</label>
                <div className="saas-input-wrap">
                  <FiLayers />
                  <select
                    id="signup-industry"
                    name="industry"
                    value={form.industry}
                    onChange={handleChange}
                  >
                    {INDUSTRIES.map((ind) => (
                      <option key={ind.id} value={ind.id}>
                        {ind.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="saas-field">
                <label htmlFor="signup-plan">Trial Tier (14 Days Free)</label>
                <div className="saas-input-wrap no-icon">
                  <select
                    id="signup-plan"
                    name="planSlug"
                    value={form.planSlug}
                    onChange={handleChange}
                  >
                    {PLANS.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name} ({p.price})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="saas-field">
              <label htmlFor="signup-password">Create Admin Password *</label>
              <div className="saas-input-wrap">
                <FiLock />
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Minimum 6 characters"
                  value={form.password}
                  onChange={handleChange}
                />
                <button
                  type="button"
                  className="saas-eye-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <MdVisibility size={18} /> : <MdVisibilityOff size={18} />}
                </button>
              </div>
            </div>

            <label className="saas-demo-checkbox">
              <input
                type="checkbox"
                name="seedSampleData"
                checked={Boolean(form.seedSampleData)}
                onChange={handleChange}
              />
              <span>Load sample demo leads &amp; follow-up so I can explore the CRM right away</span>
            </label>

            {otpRequiredStep && (
              <div className="saas-otp-box">
                <div className="saas-otp-head">
                  <strong>Verify Email Ownership</strong>
                  <button type="button" onClick={handleResendOtp} disabled={sendingOtp}>
                    {sendingOtp ? 'Sending...' : 'Resend Code'}
                  </button>
                </div>
                {otpNotice && <p className="saas-otp-note">{otpNotice}</p>}
                <div className="saas-input-wrap no-icon">
                  <input
                    id="signup-otp"
                    name="otp"
                    type="text"
                    required
                    maxLength={6}
                    inputMode="numeric"
                    placeholder="Enter 6-digit email verification OTP"
                    value={form.otp}
                    onChange={handleChange}
                    autoFocus
                  />
                </div>
              </div>
            )}

            <button type="submit" className="saas-submit-btn" disabled={submitting}>
              {submitting
                ? (otpRequiredStep ? 'Verifying & Provisioning Workspace...' : 'Checking Details...')
                : (otpRequiredStep ? 'Verify Email & Start 14-Day Trial' : 'Create Workspace & Start Free Trial')}
              {!submitting && <FiArrowRight />}
            </button>
          </form>

          <div className="saas-signup-footer">
            <span>Already have an account?</span>
            <Link to="/login">Sign in to your workspace</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Signup;
