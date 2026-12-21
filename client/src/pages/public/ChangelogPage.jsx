import { useEffect } from 'react';
import { FiZap } from 'react-icons/fi';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import './PublicSite.css';

const LATEST_CHANGELOG_ID = '2026-12-launch-v1';

const RELEASES = [
  {
    version: 'Launch Polish & Trust Update',
    date: 'December 2026',
    tag: 'New',
    items: [
      'Added live public System Status (/status) probing API & MongoDB latency.',
      'Launched Embeddable Website Lead/Chat Bubble Widget (/sales/web-widget) with live preview.',
      'Added App Shell Shimmer Skeletons, branded boot screen & First-Login Welcome Tour.',
      'Added safe Super Admin platform summary JSON export & encrypted backup metadata view.',
    ],
  },
  {
    version: 'Production Launch Readiness Suite',
    date: 'December 2026',
    tag: 'Security',
    items: [
      'Public SaaS Marketing Landing (/), live /pricing, /book-demo, /contact & legal pages (/privacy, /terms, /refund-policy, /data-deletion).',
      'Global React ErrorBoundary with deploy stale-chunk auto-reload & friendly 404 page.',
      'Trial Demo Data Seeder & 1-click cleanup inside Setup Wizard.',
      'Super Admin Ops Health Console (/super-admin/ops-health) with Cron Tracker, SMTP Tester, Webhook Replay Logs & DPDP deletion queue.',
    ],
  },
  {
    version: 'Enterprise Industry-Level Pro Suite',
    date: 'December 2026',
    tag: 'New',
    items: [
      'Real-Time SSE Event Hub with muteable live lead/visit/POS popups & PWA Install Prompt.',
      'Field Sales GPS Check-In/Out with route distance & lead remark sync.',
      'Sales Targets, Leaderboard & Daily 9 AM Founder Morning Briefing.',
      'UPI Payment Links, Automated Overdue Recovery Drip, AI Lead Scoring & Hinglish Business Copilot.',
      'Universal POS & 80mm Thermal Receipts/KOT, Real Estate Tower Matrix, and Healthcare OPD Queue & Digital Rx.',
    ],
  },
  {
    version: 'Freelancer Management & Isolated Portal',
    date: 'December 2026',
    tag: 'Improved',
    items: [
      'Admin Freelancers Hub with KYC verification, NDA e-Sign, Password Reset & Commission Approval Queue.',
      'Isolated mobile-first /freelancer portal with Quick Add, CSV/Notes Import, contact masking & /f/:code referral form.',
    ],
  },
];

export default function ChangelogPage() {
  useEffect(() => {
    localStorage.setItem('radhix_changelog_seen', LATEST_CHANGELOG_ID);
  }, []);

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <main className="pub-legal-doc">
        <h1 style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <FiZap color="#4f46e5" /> What&apos;s New in Radhix CRM
        </h1>
        <p style={{ color: '#64748b', marginBottom: 28 }}>Verified product updates shipped to production.</p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {RELEASES.map((rel) => (
            <article key={rel.version} className="pub-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 19 }}>{rel.version}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: rel.tag === 'Security' ? '#fee2e2' : '#e0e7ff', color: rel.tag === 'Security' ? '#991b1b' : '#3730a3' }}>
                    {rel.tag}
                  </span>
                  <span style={{ fontSize: 12.5, color: '#64748b' }}>{rel.date}</span>
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, color: '#334155', fontSize: 14, lineHeight: 1.7 }}>
                {rel.items.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </main>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
