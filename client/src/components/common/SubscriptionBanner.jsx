import { useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FiAlertTriangle, FiClock, FiLock, FiZap, FiX, FiLogOut } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import './SubscriptionBanner.css';

const ALLOWED_EXPIRED_PREFIXES = ['/subscription', '/account/security', '/change-password'];

const computeSubscriptionState = (user) => {
  const company = user?.company;
  const sub = company?.subscription;
  if (!company || !sub) return null;

  const status = String(sub.status || 'trial').toLowerCase();
  const rawExpiry = status === 'trial' ? sub.trialEndsAt || sub.currentPeriodEnd : sub.currentPeriodEnd;
  const expiryDate = rawExpiry ? new Date(rawExpiry) : null;
  const now = new Date();

  const hasValidDate = expiryDate && !Number.isNaN(expiryDate.getTime());
  const msRemaining = hasValidDate ? expiryDate.getTime() - now.getTime() : 0;
  const daysRemaining = hasValidDate ? Math.max(0, Math.ceil(msRemaining / (1000 * 60 * 60 * 24))) : 0;

  const isStatusCurrent = status === 'trial' || status === 'active' || status === 'past_due';
  const graceDays = Number(sub.graceDays ?? 3);
  const daysPastDue = !hasValidDate || msRemaining > 0 ? 0 : Math.floor(Math.abs(msRemaining) / (1000 * 60 * 60 * 24));
  const isInGracePeriod = isStatusCurrent && hasValidDate && msRemaining <= 0 && daysPastDue < graceDays;
  const graceDaysLeft = isInGracePeriod ? graceDays - daysPastDue : 0;
  const isExpired = (!isStatusCurrent || !hasValidDate || msRemaining <= 0) && !isInGracePeriod;

  return {
    companyName: company.name || 'Your Workspace',
    supportEmail: company.branding?.supportEmail || company.email || '',
    planName: sub.plan?.name || (sub.planSlug ? `${String(sub.planSlug).toUpperCase()} Plan` : 'Starter Plan'),
    status,
    daysRemaining,
    graceDaysLeft,
    isInGracePeriod,
    expiryDate,
    isExpired,
  };
};

const SubscriptionBanner = ({ children }) => {
  const { user, isSuperAdmin, isAdmin, logout } = useAuth();
  const location = useLocation();
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const subState = useMemo(() => {
    if (!user || isSuperAdmin) return null;
    return computeSubscriptionState(user);
  }, [user, isSuperAdmin]);

  if (!subState) {
    return <>{children}</>;
  }

  const isAllowedPath = ALLOWED_EXPIRED_PREFIXES.some((prefix) => location.pathname.startsWith(prefix));

  // Hard Paywall Gate if subscription has expired and user is outside billing/security pages
  if (subState.isExpired && !isAllowedPath) {
    return (
      <div className="saas-paywall-shell">
        <div className="saas-paywall-card">
          <div className="saas-paywall-icon">
            <FiLock size={28} />
          </div>
          <span className="saas-paywall-badge">
            {subState.status === 'trial'
              ? 'FREE TRIAL ENDED'
              : subState.status === 'active'
                ? 'SUBSCRIPTION EXPIRED'
                : `SUBSCRIPTION ${subState.status.toUpperCase()}`}
          </span>
          <h2>{subState.companyName} needs an active plan to continue</h2>
          <p>
            Your <strong>{subState.planName}</strong> access ended
            {subState.expiryDate ? ` on ${subState.expiryDate.toLocaleDateString('en-IN')}` : ''}.
            All your leads, deals, invoices, and team records are safely preserved.
          </p>

          {isAdmin ? (
            <div className="saas-paywall-actions">
              <Link to="/subscription" className="saas-paywall-primary-btn">
                <FiZap /> Upgrade &amp; Reactivate Workspace
              </Link>
              <button type="button" className="saas-paywall-secondary-btn" onClick={logout}>
                <FiLogOut /> Sign Out
              </button>
            </div>
          ) : (
            <div className="saas-paywall-employee-note">
              <p>
                Please contact your Workspace Administrator
                {subState.supportEmail ? ` (${subState.supportEmail})` : ''} to renew the company subscription.
              </p>
              <button type="button" className="saas-paywall-secondary-btn" onClick={logout}>
                <FiLogOut /> Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const shouldShowStrip =
    !bannerDismissed &&
    (subState.isExpired || subState.isInGracePeriod || subState.status === 'trial' || subState.daysRemaining <= 5);

  return (
    <>
      {shouldShowStrip && (
        <div className={`saas-trial-strip ${subState.isExpired || subState.isInGracePeriod || subState.daysRemaining <= 2 ? 'is-urgent' : ''}`}>
          <div className="saas-trial-strip-left">
            {subState.isExpired || subState.isInGracePeriod || subState.daysRemaining <= 2 ? <FiAlertTriangle /> : <FiClock />}
            <span>
              {subState.isInGracePeriod
                ? `Grace Period Active (${subState.planName}): ${subState.graceDaysLeft} day(s) left before workspace lock. Renew now to avoid interruption.`
                : subState.isExpired
                ? `Your ${subState.planName} has expired. Complete payment below to restore full workspace access.`
                : subState.status === 'trial'
                  ? `Free Trial Active (${subState.planName}): ${subState.daysRemaining} day(s) remaining.`
                  : `Renewal Reminder (${subState.planName}): ${subState.daysRemaining} day(s) left in current billing cycle.`}
            </span>
          </div>
          <div className="saas-trial-strip-right">
            {isAdmin && !location.pathname.startsWith('/subscription') && (
              <Link to="/subscription" className="saas-trial-upgrade-link">
                <FiZap size={13} /> {subState.isExpired ? 'Renew Now' : 'Upgrade Plan'}
              </Link>
            )}
            {!subState.isExpired && (
              <button
                type="button"
                className="saas-trial-close-btn"
                onClick={() => setBannerDismissed(true)}
                aria-label="Dismiss reminder"
              >
                <FiX size={15} />
              </button>
            )}
          </div>
        </div>
      )}
      {children}
    </>
  );
};

export default SubscriptionBanner;
