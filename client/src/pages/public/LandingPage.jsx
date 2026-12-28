import { Link } from 'react-router-dom';
import {
  FiArrowRight,
  FiCheckCircle,
  FiZap,
  FiShield,
  FiMapPin,
  FiCpu,
  FiShoppingCart,
  FiUsers,
  FiDollarSign,
  FiFileText,
  FiTrendingUp,
} from 'react-icons/fi';
import { INDUSTRY_SUITES } from '../../constants/industrySuites';
import { usePageMeta } from '../../utils/usePageMeta';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import RoiCalculator from './RoiCalculator';
import './PublicSite.css';

const FEATURES = [
  { icon: FiTrendingUp, title: 'Sales CRM & Live Lead Routing', desc: 'Meta Ads, IndiaMART, Justdial & web forms capture leads automatically with Round-Robin assignment & duplicate guard.' },
  { icon: FiCpu, title: 'AI Copilot & Lead Scoring', desc: 'Transparent Hot/Warm/Cold lead scoring, Hinglish/English business Q&A & ready-to-send WhatsApp/email drafts.' },
  { icon: FiMapPin, title: 'Field Sales GPS Tracking', desc: 'Mobile GPS check-in/check-out, route distance tracking, meeting outcomes & lead remark sync in real time.' },
  { icon: FiUsers, title: 'Isolated Freelancer Portal', desc: 'Onboard external freelancers with referral links, contact masking, KYC verification, NDA e-Sign & commission approvals.' },
  { icon: FiDollarSign, title: 'GST Billing, UPI & Tally XML', desc: 'Automated overdue invoice recovery drip, direct UPI links, GSTR-1 JSON/CSV & Tally Prime XML exports.' },
  { icon: FiShoppingCart, title: 'Universal POS & Thermal Print', desc: 'Fast billing counter for Retail, Restaurant (KOT), Salon & Clinic with 80mm thermal receipts & daily Z-report.' },
  { icon: FiFileText, title: 'Contracts, e-Sign & Client Portal', desc: 'Share tokenized client portals for invoices, assets, tickets & legally dated digital contract signatures.' },
  { icon: FiShield, title: 'Enterprise Security & 2FA', desc: 'Tenant isolation, TOTP 2FA, lead contact masking, CSV export lock, immutable audit trail & DPDP compliance controls.' },
  { icon: FiZap, title: 'Complete HRM & Payroll', desc: 'Attendance, leaves, recruitment, onboarding, skill matrix, appraisals, salary structures & payslip PDF generation.' },
];

const FAQS = [
  { q: 'Can I use Radhix CRM for multiple industries or branches?', a: 'Yes. Switch seamlessly across 11 industry suites (Real Estate, Coaching Institute, Healthcare, Restaurant, Salon, Retail, Manufacturing, Construction, Automotive, Travel & Gym) with branch-level management.' },
  { q: 'Does it work on mobile phones without installing an app?', a: 'Yes. Radhix CRM is a responsive Progressive Web App (PWA) — open it on Android or iOS and install it right onto your home screen.' },
  { q: 'How do Meta Ads, Justdial & IndiaMART leads come inside?', a: 'Connect once using your workspace Webhook URL and secret key. Every incoming lead is deduplicated, auto-assigned, and pushed with a live browser alert.' },
  { q: 'Is there a free trial before paying?', a: 'Yes. New workspaces get a 14-day free trial with sample demo data loader so your team can test everything before going live.' },
  { q: 'Can we export our data or request deletion later?', a: 'Yes. Workspace admins can export backups anytime and submit DPDP-compliant account deletion requests directly from Security Center.' },
];

export default function LandingPage() {
  usePageMeta({
    title: 'All-in-One Multi-Industry SaaS CRM',
    description: 'Run Sales CRM, Meta/IndiaMART Lead Intake, WhatsApp Inbox, AI Copilot, Field GPS Visits, GST/Tally Billing, HRM & 11 Industry Suites from one platform.',
    path: '/',
  });
  return (
    <div className="pub-shell">
      <PublicNavbar />

      <section className="pub-hero">
        <span className="pub-eyebrow"><FiZap /> One SaaS OS for 11+ Industries</span>
        <h1>
          Run Sales, Operations, Billing &amp; Teams from{' '}
          <span className="pub-gradient-text">One Powerful CRM</span>
        </h1>
        <p>
          Stop juggling spreadsheets, WhatsApp chats, HR tools, and billing software. Radhix CRM unifies Lead Automation, Field GPS Visits, AI Scoring, GST/Tally Billing, POS, HRM, and isolated Freelancer &amp; Client Portals.
        </p>
        <div className="pub-hero-cta">
          <Link to="/signup" className="pub-btn pub-btn-primary pub-btn-lg">
            Start 14-Day Free Trial <FiArrowRight />
          </Link>
          <Link to="/book-demo" className="pub-btn pub-btn-outline pub-btn-lg">
            Book a Live Demo
          </Link>
          <Link to="/pricing" className="pub-btn pub-btn-outline pub-btn-lg">
            View Pricing
          </Link>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 22, marginTop: 32, fontSize: 13.5, color: '#475569', fontWeight: 600 }}>
          <span><FiCheckCircle style={{ color: '#10b981', verticalAlign: 'middle' }} /> Multi-Tenant Security</span>
          <span><FiCheckCircle style={{ color: '#10b981', verticalAlign: 'middle' }} /> Mobile PWA Ready</span>
          <span><FiCheckCircle style={{ color: '#10b981', verticalAlign: 'middle' }} /> GST &amp; Tally XML Export</span>
          <span><FiCheckCircle style={{ color: '#10b981', verticalAlign: 'middle' }} /> 1-Click Demo Data</span>
        </div>
      </section>

      <section id="features" className="pub-section">
        <div className="pub-section-head">
          <h2>Everything Built to Close Deals &amp; Scale Fast</h2>
          <p>Designed from day one for high-velocity sales teams, service businesses, and multi-branch enterprises.</p>
        </div>
        <div className="pub-grid-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="pub-card">
                <div className="pub-icon-box"><Icon /></div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="industries" style={{ background: '#f8fafc', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0' }}>
        <div className="pub-section">
          <div className="pub-section-head">
            <h2>11 Dedicated Industry Suites Included</h2>
            <p>Tailored pipelines, trackers, and counter tools — including Real Estate Tower Matrix, Clinic OPD Queue &amp; Digital Rx, and Universal Thermal POS.</p>
          </div>
          <div className="pub-suite-grid">
            {INDUSTRY_SUITES.map((suite) => (
              <div key={suite.id} className="pub-suite-chip">
                <span style={{ fontSize: 20 }}>{suite.emoji}</span>
                <span>{suite.shortName}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pub-section">
        <RoiCalculator />
        <div className="pub-trust-strip" style={{ marginTop: 28 }}>
          <div><FiShield /> <span>DPDP-Ready Compliance</span></div>
          <div><FiCheckCircle /> <span>ISO-Style Audit Trail</span></div>
          <div><FiZap /> <span>99.9% Target Uptime Architecture</span></div>
          <div><FiDollarSign /> <span>100% Indian GST &amp; ₹ Ready</span></div>
        </div>
      </section>

      <section className="pub-section">
        <div className="pub-section-head">
          <h2>Frequently Asked Questions</h2>
          <p>Clear answers before you start your trial.</p>
        </div>
        <div style={{ maxWidth: 820, margin: '0 auto' }}>
          {FAQS.map((f) => (
            <details key={f.q} className="pub-faq-item">
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <div className="pub-cta-band">
        <h2 style={{ margin: '0 0 10px', fontSize: 'clamp(26px,3.5vw,38px)', fontWeight: 800 }}>
          Ready to Modernize Your Entire Business?
        </h2>
        <p style={{ margin: '0 auto 24px', maxWidth: 560, color: '#e2e8f0', fontSize: 15.5 }}>
          Launch your branded workspace in minutes with optional sample data to explore every workflow immediately.
        </p>
        <div className="pub-hero-cta">
          <Link to="/signup" className="pub-btn pub-btn-lg" style={{ background: '#ffffff', color: '#312e81' }}>
            Create Free Workspace <FiArrowRight />
          </Link>
          <Link to="/book-demo" className="pub-btn pub-btn-lg" style={{ background: 'rgba(255,255,255,0.14)', color: '#ffffff', borderColor: 'rgba(255,255,255,0.3)' }}>
            Schedule Walkthrough
          </Link>
        </div>
      </div>

      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
