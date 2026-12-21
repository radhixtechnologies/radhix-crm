import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiCheckCircle, FiArrowRight } from 'react-icons/fi';
import api from '../../services/api';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import './PublicSite.css';

export default function PricingPage() {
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
              const price = billing === 'yearly'
                ? Math.round((plan.yearlyPrice ?? (plan.monthlyPrice || 0) * 10) / 12)
                : Math.round(plan.monthlyPrice ?? plan.price ?? 0);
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
                    <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>{plan.description || 'Complete workspace access'}</p>
                  </div>
                  <div>
                    <span className="pub-price-amount">₹{price.toLocaleString('en-IN')}</span>
                    <span style={{ color: '#64748b', fontSize: 14 }}> / month</span>
                    {billing === 'yearly' && plan.yearlyPrice != null && (
                      <div style={{ fontSize: 12, color: '#059669', fontWeight: 700, marginTop: 2 }}>
                        Billed ₹{Number(plan.yearlyPrice).toLocaleString('en-IN')} yearly
                      </div>
                    )}
                  </div>
                  <ul className="pub-feature-list" style={{ flex: 1 }}>
                    {(plan.features?.length ? plan.features : [
                      `Up to ${plan.limits?.maxUsers ?? 10} users`,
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
      </section>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
