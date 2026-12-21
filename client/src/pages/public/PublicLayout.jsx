import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { launchService } from '../../services/launchService';
import './PublicSite.css';

export function PublicNavbar() {
  return (
    <header className="pub-nav">
      <Link to="/" className="pub-brand">
        <img src="/radhix-logo.png" alt="Radhix CRM" />
        <span>Radhix CRM</span>
      </Link>
      <nav className="pub-nav-links" aria-label="Primary navigation">
        <Link to="/#features">Features</Link>
        <Link to="/#industries">Industries</Link>
        <Link to="/pricing">Pricing</Link>
        <Link to="/book-demo">Book Demo</Link>
        <Link to="/contact">Contact</Link>
      </nav>
      <div className="pub-nav-cta">
        <Link to="/login" className="pub-btn pub-btn-outline">Login</Link>
        <Link to="/signup" className="pub-btn pub-btn-primary">Start Free Trial</Link>
      </div>
    </header>
  );
}

export function PublicFooter() {
  const [info, setInfo] = useState({
    companyName: 'Radhix Technologies',
    supportEmail: 'support@radhix.com',
    gstin: '',
  });

  useEffect(() => {
    launchService.getPublicInfo()
      .then((res) => {
        if (res.data?.data) setInfo((prev) => ({ ...prev, ...res.data.data }));
      })
      .catch(() => {});
  }, []);

  return (
    <footer className="pub-footer">
      <div className="pub-footer-grid">
        <div>
          <h4 style={{ fontSize: 17 }}>Radhix CRM</h4>
          <p style={{ fontSize: 13, lineHeight: 1.6, margin: 0, color: '#94a3b8' }}>
            All-in-one multi-industry SaaS platform for Sales CRM, WhatsApp Automation, HRM, GST Billing, POS &amp; Freelancer Portals.
          </p>
        </div>
        <div>
          <h4>Product</h4>
          <Link to="/pricing">Pricing &amp; Plans</Link>
          <Link to="/book-demo">Book Live Demo</Link>
          <Link to="/status">System Status</Link>
          <Link to="/changelog">What&apos;s New</Link>
          <Link to="/developers">Developer API</Link>
          <Link to="/contact">Contact Sales</Link>
          <Link to="/signup">Start 14-Day Trial</Link>
        </div>
        <div>
          <h4>Legal &amp; Compliance</h4>
          <Link to="/privacy">Privacy Policy</Link>
          <Link to="/terms">Terms of Service</Link>
          <Link to="/refund-policy">Refund &amp; Cancellation</Link>
          <Link to="/data-deletion">Data Deletion (DPDP)</Link>
        </div>
        <div>
          <h4>Support</h4>
          <a href={`mailto:${info.supportEmail}`}>{info.supportEmail}</a>
          <p style={{ fontSize: 12.5, color: '#94a3b8', margin: '8px 0 0' }}>
            {info.companyName}
            {info.gstin ? ` · GSTIN: ${info.gstin}` : ''}
          </p>
        </div>
      </div>
      <div style={{ maxWidth: 1240, margin: '28px auto 0', paddingTop: 18, borderTop: '1px solid #1e293b', fontSize: 12.5, color: '#64748b', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
        <span>© {new Date().getFullYear()} {info.companyName}. All rights reserved.</span>
        <span>Built for Indian &amp; Global multi-industry teams.</span>
      </div>
    </footer>
  );
}

export function CookieConsentBar() {
  const [visible, setVisible] = useState(() => localStorage.getItem('radhix_cookie_ok') !== '1');
  if (!visible) return null;

  const accept = () => {
    localStorage.setItem('radhix_cookie_ok', '1');
    setVisible(false);
  };

  return (
    <div className="cookie-bar" role="dialog" aria-label="Privacy notice">
      <span>
        We use essential cookies for secure login and workspace preferences. Read our{' '}
        <Link to="/privacy">Privacy Policy</Link>.
      </span>
      <button type="button" className="pub-btn pub-btn-primary" style={{ padding: '7px 14px', fontSize: 12.5 }} onClick={accept}>
        Got it
      </button>
    </div>
  );
}
