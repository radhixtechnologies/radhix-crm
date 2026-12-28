import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../services/api';

export default function PublicLandingMicrosite() {
  const { slug } = useParams();
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: '', phone: '', email: '', message: '' });
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get(`/landing-pages/public/${slug}`)
      .then((res) => { if (active) setPage(res.data?.data || null); })
      .catch(() => { if (active) setError('This landing page is unavailable or unpublished.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/landing-pages/public/${slug}/lead`, form);
      setSubmittedMsg(res.data?.message || 'Thank you! We will call you back shortly.');
      setForm({ name: '', phone: '', email: '', message: '' });
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not submit inquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui' }}>Loading...</div>;
  if (!page) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui', padding: 24 }}>{error || 'Page not found.'}</div>;

  const accent = page.primaryColor || '#4f46e5';

  return (
    <div style={{ minHeight: '100vh', background: `linear-gradient(135deg, ${accent}15 0%, #f8fafc 60%)`, padding: '48px 18px', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ maxWidth: 960, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 32, alignItems: 'center' }}>
        <div>
          <span style={{ display: 'inline-block', padding: '5px 12px', borderRadius: 999, background: `${accent}20`, color: accent, fontWeight: 700, fontSize: 12, textTransform: 'uppercase' }}>
            {page.template?.replace('_', ' ') || 'Featured Offer'}
          </span>
          <h1 style={{ fontSize: 'clamp(28px, 4vw, 44px)', fontWeight: 800, color: '#0f172a', lineHeight: 1.15, margin: '14px 0' }}>
            {page.headline || page.title}
          </h1>
          {page.subheadline && <p style={{ fontSize: 16.5, color: '#475569', lineHeight: 1.6 }}>{page.subheadline}</p>}
          {Array.isArray(page.features) && page.features.length > 0 && (
            <ul style={{ listStyle: 'none', padding: 0, marginTop: 22, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {page.features.map((f, i) => (
                <li key={i} style={{ display: 'flex', gap: 10, alignItems: 'center', color: '#1e293b', fontWeight: 600 }}>
                  <span style={{ width: 22, height: 22, borderRadius: 999, background: accent, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 12 }}>✓</span>
                  {f}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div style={{ background: '#fff', borderRadius: 20, padding: 28, boxShadow: '0 20px 50px rgba(15,23,42,0.1)', border: '1px solid #e2e8f0' }}>
          {submittedMsg ? (
            <div style={{ textAlign: 'center', padding: '28px 10px' }}>
              <div style={{ fontSize: 40, marginBottom: 8 }}>✅</div>
              <h2 style={{ margin: '0 0 8px', color: '#0f172a' }}>Request Received!</h2>
              <p style={{ color: '#475569', margin: 0 }}>{submittedMsg}</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <h2 style={{ margin: '0 0 6px', fontSize: 20, color: '#0f172a' }}>{page.ctaText || 'Get Started'}</h2>
              {error && <div style={{ color: '#dc2626', fontSize: 13 }}>{error}</div>}
              <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }} />
              <input required placeholder="Mobile Number *" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }} />
              <input type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }} />
              <textarea rows={3} placeholder="Requirement / Preferred call time" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} style={{ padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', fontSize: 14 }} />
              <button type="submit" disabled={submitting} style={{ padding: 13, borderRadius: 10, border: 'none', background: accent, color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
                {submitting ? 'Submitting...' : (page.ctaText || 'Submit Request')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
