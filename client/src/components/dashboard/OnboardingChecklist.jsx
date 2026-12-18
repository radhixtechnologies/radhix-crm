import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiCircle, FiChevronRight, FiX, FiZap } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { subscriptionService } from '../../services/subscriptionService';
import './OnboardingChecklist.css';

const OnboardingChecklist = () => {
  const { isAdmin, isSuperAdmin } = useAuth();
  const [data, setData] = useState(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!isAdmin || isSuperAdmin) return;
    let active = true;
    subscriptionService
      .getOnboardingStatus()
      .then((res) => {
        if (active && res.data?.success) {
          setData(res.data.data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAdmin, isSuperAdmin]);

  if (!isAdmin || isSuperAdmin || !visible || !data || data.dismissed) {
    return null;
  }

  if (data.completedCount >= data.totalSteps) {
    return null;
  }

  const handleDismiss = async () => {
    setVisible(false);
    try {
      await subscriptionService.dismissOnboarding(true);
    } catch {
      // Ignore dismiss error silently
    }
  };

  return (
    <section className="saas-onboarding-card">
      <div className="saas-onboarding-head">
        <div className="saas-onboarding-title-group">
          <span className="saas-onboarding-pill">
            <FiZap size={12} /> QUICK START SETUP
          </span>
          <h3>Get your workspace ready ({data.completedCount}/{data.totalSteps} completed)</h3>
        </div>
        <button
          type="button"
          className="saas-onboarding-dismiss"
          onClick={handleDismiss}
          title="Dismiss setup guide"
        >
          <FiX size={16} /> Dismiss
        </button>
      </div>

      <div className="saas-onboarding-progress-track">
        <div className="saas-onboarding-progress-fill" style={{ width: `${data.percentage || 0}%` }} />
      </div>

      <div className="saas-onboarding-steps">
        {data.steps.map((step) => (
          <Link
            key={step.id}
            to={step.path}
            className={`saas-onboarding-step ${step.done ? 'is-done' : ''}`}
          >
            <span className="step-check">
              {step.done ? <FiCheckCircle /> : <FiCircle />}
            </span>
            <span className="step-text">
              <strong>{step.title}</strong>
              <small>{step.description}</small>
            </span>
            <FiChevronRight className="step-arrow" />
          </Link>
        ))}
      </div>
    </section>
  );
};

export default OnboardingChecklist;
