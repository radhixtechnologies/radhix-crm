import { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FiArrowRight, FiX, FiCheckCircle, FiZap, FiUsers, FiDollarSign, FiGlobe } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import '../../styles/pro-suite.css';

const ADMIN_STEPS = [
  { icon: FiZap, title: 'Load Sample Data or First Lead', desc: 'Explore every screen immediately using 1-click Demo Data in Setup Wizard (wipe cleanly before going live).', cta: 'Open Setup Wizard', path: '/settings/setup-wizard' },
  { icon: FiGlobe, title: 'Connect Leads & Web Widget', desc: 'Capture leads automatically from Meta Ads, IndiaMART, Justdial, or your website chat bubble.', cta: 'Open Web Widget', path: '/sales/web-widget' },
  { icon: FiUsers, title: 'Invite Team or Freelancers', desc: 'Onboard internal reps or external freelancers with isolated portals, contact masking & NDA e-Sign.', cta: 'Open Freelancers', path: '/sales/freelancers' },
  { icon: FiDollarSign, title: 'Set UPI, Targets & Morning Briefing', desc: 'Automate overdue invoice recovery, monthly team leaderboards & daily 9 AM founder digests.', cta: 'Open Targets', path: '/sales/targets' },
];

export default function WelcomeTourModal({ forceOpen = false, onClose }) {
  const { isAuthenticated, user, roleSlug } = useAuth();
  const navigate = useNavigate();
  const { pathname: currentPath } = useLocation();
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);

  const storageKey = user?._id ? `radhix_welcome_done_${user._id}` : null;
  const isAdmin = roleSlug === 'admin' || roleSlug === 'super_admin';
  const publicOrIsolated = [
    '/login', '/signup', '/forgot-password', '/reset-password',
    '/pricing', '/book-demo', '/contact', '/privacy', '/terms',
    '/refund-policy', '/data-deletion', '/status', '/changelog',
    '/developers', '/portal', '/contract', '/quote', '/f/', '/forms', '/book', '/offer', '/freelancer',
  ];
  const isHiddenPath = currentPath === '/' || publicOrIsolated.some((p) => currentPath.startsWith(p));

  useEffect(() => {
    if (forceOpen) {
      setVisible(true);
      setStep(0);
      return;
    }
    if (!isAuthenticated || !isAdmin || !storageKey || isHiddenPath) return;
    if (localStorage.getItem(storageKey) !== '1') {
      const t = setTimeout(() => setVisible(true), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [forceOpen, isAuthenticated, isAdmin, storageKey, isHiddenPath]);

  if (!visible || (!forceOpen && isHiddenPath)) return null;

  const dismiss = () => {
    if (storageKey) localStorage.setItem(storageKey, '1');
    setVisible(false);
    if (onClose) onClose();
  };

  const current = ADMIN_STEPS[step];
  const Icon = current.icon;

  return (
    <div className="pro-modal-backdrop" onClick={dismiss}>
      <div className="pro-modal" style={{ maxWidth: 490 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Workspace welcome tour">
        <div className="pro-modal-head">
          <span className="pro-badge indigo">Quick Tour · {step + 1} / {ADMIN_STEPS.length}</span>
          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={dismiss} aria-label="Close welcome tour"><FiX /></button>
        </div>
        <div style={{ textAlign: 'center', padding: '10px 8px 18px' }}>
          <div style={{ width: 58, height: 58, borderRadius: 18, background: '#eef2ff', color: '#4f46e5', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}>
            <Icon size={26} />
          </div>
          <h3 style={{ margin: '0 0 8px', fontSize: 21 }}>{current.title}</h3>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>{current.desc}</p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 18 }}>
          {ADMIN_STEPS.map((_, idx) => (
            <span
              key={idx}
              style={{
                width: idx === step ? 24 : 8,
                height: 8,
                borderRadius: 999,
                background: idx === step ? '#4f46e5' : '#e2e8f0',
                transition: 'all 0.2s ease',
              }}
            />
          ))}
        </div>
        <div className="pro-actions" style={{ justifyContent: 'space-between' }}>
          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={dismiss}>Skip Tour</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="pro-btn pro-btn-ghost pro-btn-sm"
              onClick={() => {
                dismiss();
                navigate(current.path);
              }}
            >
              {current.cta}
            </button>
            {step < ADMIN_STEPS.length - 1 ? (
              <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => setStep((s) => s + 1)}>
                Next <FiArrowRight />
              </button>
            ) : (
              <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={dismiss}>
                <FiCheckCircle /> Finish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
