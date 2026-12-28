import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiArrowRight, FiShield, FiLock, FiServer, FiMinus } from 'react-icons/fi';
import api from '../../services/api';
import { usePageMeta } from '../../utils/usePageMeta';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import RoiCalculator from './RoiCalculator';
import './PublicSite.css';

const COMPARISON_ROWS = [
  { feature: 'Multi-Tenant Isolated Workspace', starter: true, growth: true, enterprise: true },
  { feature: 'Sales CRM, Leads & Next-Day Follow-ups', starter: true, growth: true, enterprise: true },
  { feature: 'GST Invoices, UPI Recovery & Tally XML', starter: true, growth: true, enterprise: true },
  { feature: 'Meta Ads, IndiaMART & Justdial Intake', starter: '1 Portal', growth: 'All Portals', enterprise: 'All + Custom' },
  { feature: 'WhatsApp Live Inbox & /kb Auto-Responder', starter: false, growth: true, enterprise: true },
  { feature: 'AI Copilot, Scoring & Deal Risk Alerts', starter: false, growth: true, enterprise: true },
  { feature: 'HRM, Attendance, Payroll & PF/ESI Loans', starter: 'Basic', growth: true, enterprise: true },
  { feature: 'Field Sales GPS Visits & Offline Queue', starter: false, growth: true, enterprise: true },
  { feature: 'Freelancer, Partner & Agency Reseller Portal', starter: false, growth: 'Partners', enterprise: 'Full Reseller' },
  { feature: 'SSO, White-Label Branding & Audit Trail', starter: false, growth: 'Audit Trail', enterprise: true },
  { feature: 'Dedicated Industry Suites (11 Verticals)', starter: '1 Suite', growth: 'Up to 3', enterprise: 'All 11 Suites' },
];

function renderMatrixCell(val) {
  if (val === true) return <FiCheckCircle color="#10b981" size={18} aria-label="Included" />;
  if (val === false) return <FiMinus color="#94a3b8" size={16} aria-label="Not included" />;
  return <span style={{ fontSize: 12.5, fontWeight: 700, color: '#4338ca' }}>{val}</span>;
}

export default function PricingPage() {
  usePageMeta({
    title: 'Pricing & Plans (₹)',
    description: 'Transparent INR pricing for Radhix CRM. Compare Starter, Growth & Enterprise plans with 14-day free trial, GST invoicing, WhatsApp Inbox & HRM.',
    path: '/pricing',
  });
  const [plans, setPlans] = useState([]);
  const [billing, setBilling] = useState('monthly');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/subscription/plans')
      .then((res) => {
        const list = res.data?.data || res.data?.plans || [];
        setPlans(Array.isArray(list) ? list : []);
      })
      .catch(() => setPlans([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <section className="pub-section">
        <div className="pub-section-head">
          <span className="pub-eyebrow">Simple, Transparent Pricing</span>
          <h2>Plans That Grow With Your Team</h2>
          <p>Start with a 14-day free trial. Upgrade, switch, or cancel anytime.</p>
          <div style={{ display: 'inline-flex', gap: 6, marginTop: 22, padding: 5, borderRadius: 12, background: '#f1f5f9', border: '1px solid #e2e8f0' }}>
            <button
              type="button"
              className="pub-btn"
              style={{
                background: billing === 'monthly' ? '#4f46e5' : 'transparent',
                color: billing === 'monthly' ? '#fff' : '#475569',
                padding: '8px 18px',
              }}
              onClick={() => setBilling('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className="pub-btn"
              style={{
                background: billing === 'yearly' ? '#4f46e5' : 'transparent',
                color: billing === 'yearly' ? '#fff' : '#475569',
                padding: '8px 18px',
              }}
              onClick={() => setBilling('yearly')}
            >
              Yearly (Best Value)
            </button>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>Loading live plans...</div>
        ) : plans.length === 0 ? (
          <div className="pub-card" style={{ textAlign: 'center', maxWidth: 520, margin: '0 auto' }}>
            <h3>Custom Enterprise Pricing</h3>
            <p style={{ margin: '10px 0 18px' }}>Talk with our team to tailor modules, seats, and industry suites for your organization.</p>
            <Link to="/book-demo" className="pub-btn pub-btn-primary">Request Quote <FiArrowRight /></Link>
          </div>
        ) : (
          <div className="pub-grid-3">
            {plans.map((plan, idx) => {
              const monthly = Number(plan.priceMonthly ?? plan.monthlyPrice ?? plan.price ?? 0);
              const yearly = plan.priceYearly ?? plan.yearlyPrice ?? (monthly > 0 ? monthly * 10 : null);
              const price = billing === 'yearly'
                ? Math.round((yearly ?? monthly * 10) / 12)
                : Math.round(monthly);
              const isFeatured = Boolean(plan.isPopular || idx === 1);
              return (
                <div key={plan._id || plan.slug} className={`pub-price-card ${isFeatured ? 'featured' : ''}`}>
                  {isFeatured && (
                    <span style={{ position: 'absolute', top: -12, right: 20, background: '#4f46e5', color: '#fff', fontSize: 11, fontWeight: 800, padding: '4px 12px', borderRadius: 999 }}>
                      RECOMMENDED
                    </span>
                  )}
                  <div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 21 }}>{plan.name}</h3>
                    <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>{plan.tagline || plan.description || 'Complete workspace access'}</p>
                  </div>
                  <div>
                    <span className="pub-price-amount">₹{price.toLocaleString('en-IN')}</span>
                    <span style={{ color: '#64748b', fontSize: 14 }}> / month</span>
                    {billing === 'yearly' && yearly != null && (
                      <div style={{ fontSize: 12, color: '#059669', fontWeight: 700, marginTop: 2 }}>
                        Billed ₹{Number(yearly).toLocaleString('en-IN')} yearly
                      </div>
                    )}
                  </div>
                  <ul className="pub-feature-list" style={{ flex: 1 }}>
                    {(plan.features?.length ? plan.features : [
                      `Up to ${plan.limits?.maxEmployees ?? plan.limits?.maxUsers ?? 10} users`,
                      `${plan.limits?.maxLeads ?? 'Unlimited'} leads`,
                      'Sales CRM & WhatsApp Inbox',
                      'GST Invoices & Reports',
                    ]).map((feat, i) => (
                      <li key={i}><FiCheckCircle color="#10b981" style={{ flexShrink: 0 }} /> <span>{feat}</span></li>
                    ))}
                  </ul>
                  <Link
                    to={`/signup?plan=${encodeURIComponent(plan.slug || '')}`}
                    className={`pub-btn ${isFeatured ? 'pub-btn-primary' : 'pub-btn-outline'}`}
                    style={{ width: '100%' }}
                  >
                    Start Free Trial <FiArrowRight />
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        <div className="pub-trust-strip" style={{ marginTop: 40 }}>
          <div><FiShield /> <span>DPDP-Ready Data Privacy</span></div>
          <div><FiLock /> <span>Strict Tenant Isolation &amp; 2FA</span></div>
          <div><FiServer /> <span>Encrypted Daily Backups</span></div>
          <div><FiCheckCircle /> <span>GST Tax Invoice Included (₹)</span></div>
        </div>

        <div style={{ marginTop: 56 }}>
          <div className="pub-section-head" style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 'clamp(22px, 2.8vw, 32px)' }}>Compare Plan Capabilities</h2>
            <p>Pick the exact feature set your team needs today and upgrade anytime with zero data loss.</p>
          </div>
          <div className="pub-matrix-wrap">
            <table className="pub-matrix">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Starter</th>
                  <th className="featured-col">Growth</th>
                  <th>Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td>{row.feature}</td>
                    <td>{renderMatrixCell(row.starter)}</td>
                    <td className="featured-col">{renderMatrixCell(row.growth)}</td>
                    <td>{renderMatrixCell(row.enterprise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div style={{ marginTop: 56 }}>
          <RoiCalculator />
        </div>
      </section>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
