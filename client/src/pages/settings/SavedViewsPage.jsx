import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiBookmark, FiExternalLink, FiPlus, FiRefreshCw, FiTrash2, FiStar } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const MODULE_PATHS = {
  leads: '/sales/leads',
  deals: '/sales/deals',
  clients: '/sales/clients',
  invoices: '/finance/invoices',
  tickets: '/support/tickets',
};

export default function SavedViewsPage() {
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ module: 'leads', name: '', status: '', search: '', isShared: true, isPinned: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/saved-views');
      setViews(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load saved views.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const filters = {};
      if (form.status.trim()) filters.status = form.status.trim();
      if (form.search.trim()) filters.search = form.search.trim();
      const res = await api.post('/saved-views', {
        module: form.module,
        name: form.name,
        filters,
        isShared: form.isShared,
        isPinned: form.isPinned,
      });
      toast.success(res.data?.message || 'Saved view created!');
      setForm({ module: 'leads', name: '', status: '', search: '', isShared: true, isPinned: false });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save view.');
    }
  };

  const buildUrl = (view) => {
    const base = MODULE_PATHS[view.module] || '/sales/leads';
    const params = new URLSearchParams();
    Object.entries(view.filters || {}).forEach(([k, v]) => {
      if (v) params.set(k, String(v));
    });
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiBookmark /> Saved Views &amp; Smart Filters</h1>
          <p className="pro-hero-sub">Pin frequently used filter shortcuts for your team across Leads, Deals, Clients, Invoices &amp; Tickets.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          {loading ? (
            <div className="pro-empty">Loading saved views...</div>
          ) : views.length === 0 ? (
            <div className="pro-empty">No saved views yet. Create smart tabs like &quot;Hot Meta Leads&quot; or &quot;Overdue Invoices&quot;.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {views.map((v) => (
                <div key={v._id} className="pro-kpi" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {v.isPinned && <FiStar color="#d97706" />}
                      <strong>{v.name}</strong>
                      <span className="pro-badge indigo">{v.module}</span>
                      <span className="pro-badge slate">{v.isShared ? 'Shared' : 'Private'}</span>
                    </div>
                    <div style={{ fontSize: 12, opacity: 0.72, marginTop: 4 }}>
                      Filters: {Object.keys(v.filters || {}).length ? JSON.stringify(v.filters) : 'All records'}
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <Link className="pro-btn pro-btn-primary pro-btn-sm" to={buildUrl(v)}><FiExternalLink /> Open</Link>
                    <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={async () => { try { await api.patch(`/saved-views/${v._id}/pin`); toast.success('Updated pin'); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Update failed.'); } }}>
                      <FiStar />
                    </button>
                    <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete view "${v.name}"?`)) return; try { await api.delete(`/saved-views/${v._id}`); toast.success(`Deleted "${v.name}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}>
                      <FiTrash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form className="pro-card" onSubmit={handleSave} style={{ display: 'grid', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Create Saved View</h3>
          <label className="pro-field">View Name *<input className="pro-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Qualified Leads" /></label>
          <label className="pro-field">Module
            <select className="pro-select" value={form.module} onChange={(e) => setForm({ ...form, module: e.target.value })}>
              {Object.keys(MODULE_PATHS).map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
            </select>
          </label>
          <label className="pro-field">Status Filter<input className="pro-input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} placeholder="e.g. qualified / overdue" /></label>
          <label className="pro-field">Search Keyword<input className="pro-input" value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} placeholder="Optional keyword" /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <input type="checkbox" checked={form.isShared} onChange={(e) => setForm({ ...form, isShared: e.target.checked })} /> Share with team members
          </label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
            <input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({ ...form, isPinned: e.target.checked })} /> Pin to top
          </label>
          <button type="submit" className="pro-btn pro-btn-primary">Save Smart View</button>
        </form>
      </div>
    </div>
  );
}
