import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiExternalLink, FiTrash2, FiCopy, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

const TEMPLATES = [
  { id: 'real_estate', label: 'Real Estate Project Launch' },
  { id: 'agency', label: 'Digital Agency Offer' },
  { id: 'clinic', label: 'Healthcare / Clinic Booking' },
  { id: 'coaching', label: 'Institute / Coaching Batch' },
  { id: 'general', label: 'General Lead Capture' },
];

export default function LandingPagesHub() {
  const [pages, setPages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    slug: '',
    headline: '',
    subheadline: '',
    template: 'general',
    ctaText: 'Book Free Consultation',
    primaryColor: '#4f46e5',
    featuresText: 'Instant response within 10 mins\nVerified transparent pricing\nDedicated account manager',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/landing-pages');
      setPages(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load landing pages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        features: form.featuresText.split('\n').map((s) => s.trim()).filter(Boolean),
      };
      const res = await api.post('/landing-pages', payload);
      toast.success(res.data?.message || 'Landing page published!');
      setOpen(false);
      setForm({ ...form, title: '', slug: '', headline: '', subheadline: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to publish page.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete landing page "${p.title}"?`)) return;
    try {
      await api.delete(`/landing-pages/${p._id}`);
      toast.success('Landing page removed.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete page.');
    }
  };

  const copyLink = (slug) => {
    const url = `${window.location.origin}/p/${slug}`;
    navigator.clipboard?.writeText(url).then(
      () => toast.success(`Copied: ${url}`),
      () => toast.info(url)
    );
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Landing Page Builder</h1>
          <p className="pro-hero-sub">Launch high-converting public micro-sites that auto-route every lead straight into Sales CRM.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Page</button>
        </div>
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading landing pages...</div>
        ) : pages.length === 0 ? (
          <div className="pro-empty">No landing pages yet. Create your first micro-site in 30 seconds!</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Template</th>
                  <th>Views</th>
                  <th>Leads</th>
                  <th>URL</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{p.title}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{p.headline}</div>
                    </td>
                    <td><span className="pro-badge indigo" style={{ textTransform: 'capitalize' }}>{p.template.replace('_', ' ')}</span></td>
                    <td>{p.viewsCount || 0}</td>
                    <td style={{ fontWeight: 700, color: '#059669' }}>{p.leadsCount || 0}</td>
                    <td><code>/p/{p.slug}</code></td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-ghost" onClick={() => copyLink(p.slug)} title="Copy URL"><FiCopy /></button>
                        <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer" className="pro-btn pro-btn-ghost" title="Open Live Page"><FiExternalLink /></a>
                        <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(p)} title="Delete"><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={open} onClose={() => !saving && setOpen(false)} title="Create Landing Page" size="md">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input className="form-input" required placeholder="Page Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="form-input" placeholder="Custom URL slug (optional, e.g. diwali-offer)" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <select className="form-select" value={form.template} onChange={(e) => setForm({ ...form, template: e.target.value })}>
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <input className="form-input" placeholder="Hero Headline" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} />
          <textarea className="form-input" rows={2} placeholder="Subheadline / value proposition..." value={form.subheadline} onChange={(e) => setForm({ ...form, subheadline: e.target.value })} />
          <textarea className="form-input" rows={3} placeholder="Key highlights (one per line)" value={form.featuresText} onChange={(e) => setForm({ ...form, featuresText: e.target.value })} />
          <div style={{ display: 'flex', gap: 10 }}>
            <input className="form-input" placeholder="CTA Button Label" value={form.ctaText} onChange={(e) => setForm({ ...form, ctaText: e.target.value })} style={{ flex: 1 }} />
            <input type="color" value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} style={{ width: 52, height: 42, border: 'none', borderRadius: 8 }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Publishing...' : 'Publish Page'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
