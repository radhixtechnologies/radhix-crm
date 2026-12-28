import { useCallback, useEffect, useState } from 'react';
import { FiTrendingUp, FiPlus, FiRefreshCw, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function RoasDashboardPage() {
  const [data, setData] = useState({ summary: {}, bySource: [], entries: [] });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    platform: 'meta',
    sourceKey: 'meta',
    campaignName: '',
    month: new Date().toISOString().slice(0, 7),
    spendAmount: '',
    impressions: 0,
    clicks: 0,
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/marketing/roas');
      setData(res.data?.data || { summary: {}, bySource: [], entries: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load ROAS analytics.');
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
      const res = await api.post('/marketing/roas', {
        ...form,
        spendAmount: Number(form.spendAmount) || 0,
        impressions: Number(form.impressions) || 0,
        clicks: Number(form.clicks) || 0,
      });
      toast.success(res.data?.message || 'Ad spend recorded!');
      setOpen(false);
      setForm({ ...form, campaignName: '', spendAmount: '', impressions: 0, clicks: 0, notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save ad spend.');
    }
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiTrendingUp /> Ad Spend vs Revenue (ROAS)</h1>
          <p className="pro-hero-sub">Compare Meta/Google/Portal ad spend against live CRM Leads &amp; Won Deal Revenue.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> Log Ad Spend</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><span className="pro-kpi-label">Total Ad Spend</span><strong className="pro-kpi-val">{inr(s.totalSpend)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Won Revenue</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{inr(s.totalRevenue)}</strong><span className="pro-kpi-sub">{s.totalWon || 0} won deals</span></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Blended ROAS</span><strong className="pro-kpi-val" style={{ color: '#4f46e5' }}>{s.roas ? `${s.roas}×` : '—'}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Cost Per Lead (CPL)</span><strong className="pro-kpi-val">{s.cpl ? inr(s.cpl) : '—'}</strong><span className="pro-kpi-sub">{s.totalLeads || 0} leads · {s.conversionRate || 0}% conv.</span></div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16 }}>
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Channel Attribution Breakdown</h2>
        {loading ? <div className="pro-empty">Computing live ROAS...</div> : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Source</th><th>Spend</th><th>Leads</th><th>Won Deals</th><th>Revenue</th><th>CPL</th><th>Conv %</th><th>ROAS</th></tr></thead>
              <tbody>
                {(data.bySource || []).map((row) => (
                  <tr key={row.source}>
                    <td><span className="pro-badge indigo">{row.source}</span></td>
                    <td>{inr(row.spend)}</td>
                    <td>{row.leads}</td>
                    <td>{row.wonCount}</td>
                    <td><strong>{inr(row.revenue)}</strong></td>
                    <td>{row.cpl ? inr(row.cpl) : '—'}</td>
                    <td>{row.conversionRate}%</td>
                    <td><strong style={{ color: row.roas >= 3 ? '#059669' : row.roas > 0 ? '#d97706' : undefined }}>{row.roas ? `${row.roas}×` : '—'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="pro-card">
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Ad Spend Entries</h2>
        {data.entries.length === 0 ? <div className="pro-empty">No ad spend logged yet.</div> : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Month</th><th>Platform</th><th>Campaign</th><th>Spend</th><th>Clicks / Impr</th><th /></tr></thead>
              <tbody>
                {data.entries.map((en) => (
                  <tr key={en._id}>
                    <td>{en.month}</td>
                    <td><span className="pro-badge sky">{en.platform}</span></td>
                    <td><strong>{en.campaignName}</strong></td>
                    <td>{inr(en.spendAmount)}</td>
                    <td>{en.clicks || 0} / {en.impressions || 0}</td>
                    <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete "${en.campaignName}" spend?`)) return; try { await api.delete(`/marketing/roas/${en._id}`); toast.success('Entry deleted'); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div className="pro-modal-backdrop" onClick={() => setOpen(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="pro-modal-head"><h3>Log Campaign Ad Spend</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Platform
                <select className="pro-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value, sourceKey: e.target.value })}>
                  <option value="meta">Meta Ads</option>
                  <option value="google">Google Ads</option>
                  <option value="linkedin">LinkedIn Ads</option>
                  <option value="youtube">YouTube Ads</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label className="pro-field">Map to Lead Source
                <select className="pro-select" value={form.sourceKey} onChange={(e) => setForm({ ...form, sourceKey: e.target.value })}>
                  <option value="meta">meta</option>
                  <option value="website">website</option>
                  <option value="campaign">campaign</option>
                  <option value="social-media">social-media</option>
                  <option value="indiamart">indiamart</option>
                  <option value="justdial">justdial</option>
                  <option value="other">other</option>
                </select>
              </label>
              <label className="pro-field">Campaign Name *<input className="pro-input" required value={form.campaignName} onChange={(e) => setForm({ ...form, campaignName: e.target.value })} /></label>
              <label className="pro-field">Month *<input className="pro-input" type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} /></label>
              <label className="pro-field">Spend Amount (₹) *<input className="pro-input" type="number" min="0" required value={form.spendAmount} onChange={(e) => setForm({ ...form, spendAmount: e.target.value })} /></label>
              <label className="pro-field">Clicks<input className="pro-input" type="number" min="0" value={form.clicks} onChange={(e) => setForm({ ...form, clicks: e.target.value })} /></label>
              <label className="pro-field">Impressions<input className="pro-input" type="number" min="0" value={form.impressions} onChange={(e) => setForm({ ...form, impressions: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Spend</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
