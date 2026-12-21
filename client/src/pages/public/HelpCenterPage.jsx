import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBookOpen, FiSearch, FiArrowRight, FiCommand, FiPlayCircle } from 'react-icons/fi';
import WelcomeTourModal from '../../components/common/WelcomeTourModal';
import '../../styles/pro-suite.css';

const GUIDES = [
  { cat: 'Setup', title: 'First-Time Workspace Setup & Sample Data', body: 'Open Setup Wizard to configure branding, SMTP, team invites, and click Load Demo Data to explore Leads, Deals, Invoices & Field Visits immediately.', link: '/settings/setup-wizard' },
  { cat: 'Leads', title: 'Connect Meta Ads, IndiaMART & Justdial Webhooks', body: 'Open Routing & Portals to generate your webhook secret and enable Round-Robin auto assignment with duplicate guard.', link: '/sales/routing' },
  { cat: 'Sales', title: 'Field Sales GPS Check-In & Visit Outcomes', body: 'Reps can capture GPS check-in/out directly from mobile browsers, log route distance (km), and sync outcomes straight onto the lead timeline.', link: '/sales/field-visits' },
  { cat: 'Sales', title: 'Targets, Leaderboard & 9 AM Morning Briefing', body: 'Set monthly Revenue/Deals targets and enable automated 09:00 AM IST email + copyable WhatsApp briefings for founders.', link: '/sales/targets' },
  { cat: 'AI', title: 'AI Lead Scoring & Hinglish Business Copilot', body: 'Prioritize Hot leads scored 0–100 from live Mongo signals and ask revenue/overdue questions in English or Hinglish.', link: '/sales/ai-copilot' },
  { cat: 'Freelancers', title: 'Onboard Freelancers with Isolated Portal & NDA', body: 'Add freelancers under Sales CRM → Freelancers. They get an isolated mobile-first /freelancer login, referral link /f/:code, masked contacts, KYC queue & approval-gated commissions.', link: '/sales/freelancers' },
  { cat: 'Finance', title: 'UPI Payment Links & Automated Recovery Drip', body: 'Set your merchant UPI ID in Finance → UPI & Recovery to generate payment links, WhatsApp reminders & daily 11 AM auto-email recovery drip.', link: '/finance/payment-recovery' },
  { cat: 'Finance', title: 'GST Compliance, GSTR-1 JSON/CSV & Tally XML', body: 'Export accountant-ready GSTR-1 JSON/CSV and Tally Prime XML vouchers straight from Finance → GST & Tally Export.', link: '/finance/gst-compliance' },
  { cat: 'Industries', title: 'Universal POS Billing, Real Estate Matrix & Clinic Rx', body: 'Use /industry/pos for 80mm thermal receipts & KOT, /real-estate/inventory-matrix for tower availability, and /healthcare/clinic-queue for OPD tokens & printable Rx.', link: '/industry/pos' },
  { cat: 'Security', title: '2FA, Lead Masking, CSV Export Lock & DPDP Deletion', body: 'Enable TOTP 2FA, mask phone/email from reps, block CSV downloads, and submit DPDP account deletion requests from Security Center.', link: '/settings/security' },
];

export default function HelpCenterPage() {
  const [query, setQuery] = useState('');
  const [tourOpen, setTourOpen] = useState(false);
  const q = query.trim().toLowerCase();
  const filtered = GUIDES.filter((g) => !q || g.title.toLowerCase().includes(q) || g.body.toLowerCase().includes(q) || g.cat.toLowerCase().includes(q));

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiBookOpen style={{ color: '#4f46e5' }} /> Help Center &amp; Quick Guides</h1>
          <p className="pro-hero-sub">Searchable playbooks for every module, webhook setup, keyboard shortcut &amp; security policy.</p>
        </div>
        <div style={{ minWidth: 260, position: 'relative' }}>
          <FiSearch style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input className="pro-input" style={{ paddingLeft: 36 }} placeholder="Search guides..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 18, display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center' }}>
          <span className="pro-badge indigo"><FiCommand /> Keyboard Shortcuts</span>
          <span style={{ fontSize: 13 }}><strong>Ctrl + K</strong> — Open Global Command Palette</span>
          <span style={{ fontSize: 13 }}><strong>Esc</strong> — Close Active Drawer / Modal</span>
        </div>
        <div className="pro-actions" style={{ gap: 8 }}>
          <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => setTourOpen(true)}><FiPlayCircle /> Replay Welcome Tour</button>
          <Link to="/status" className="pro-btn pro-btn-ghost pro-btn-sm">System Status</Link>
          <Link to="/changelog" className="pro-btn pro-btn-ghost pro-btn-sm">What&apos;s New</Link>
        </div>
      </div>
      {tourOpen && <WelcomeTourModal forceOpen onClose={() => setTourOpen(false)} />}

      <div className="pro-grid-2">
        {filtered.map((g) => (
          <div key={g.title} className="pro-card" style={{ marginTop: 0 }}>
            <span className="pro-badge sky" style={{ marginBottom: 8 }}>{g.cat}</span>
            <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{g.title}</h3>
            <p style={{ margin: '0 0 12px', fontSize: 13.5, color: '#64748b', lineHeight: 1.55 }}>{g.body}</p>
            <Link to={g.link} className="pro-btn pro-btn-ghost pro-btn-sm">Open Module <FiArrowRight /></Link>
          </div>
        ))}
      </div>
    </div>
  );
}
