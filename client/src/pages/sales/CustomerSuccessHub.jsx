import { useCallback, useEffect, useState } from 'react';
import { FiHeart, FiPlus, FiCopy, FiExternalLink, FiTrash2, FiRefreshCw, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function CustomerSuccessHub() {
  const [tab, setTab] = useState('health');
  const [data, setData] = useState({ summary: {}, atRiskCount: 0, surveys: [], health: [], clients: [] });
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ type: 'nps', clientId: '', recipientName: '', recipientEmail: '', title: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/customer-success/overview');
      setData(res.data?.data || { summary: {}, atRiskCount: 0, surveys: [], health: [], clients: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load customer success data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleClientPick = (clientId) => {
    const c = (data.clients || []).find((x) => x._id === clientId);
    setForm((p) => ({
      ...p,
      clientId,
      recipientName: c ? c.name : p.recipientName,
      recipientEmail: c ? c.email || '' : p.recipientEmail,
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.recipientName.trim()) {
      toast.error('Recipient name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/customer-success/surveys', form);
      toast.success(res.data?.message || 'Survey link generated!');
      setShowNew(false);
      setForm({ type: 'nps', clientId: '', recipientName: '', recipientEmail: '', title: '' });
      setTab('surveys');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create survey.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (survey) => {
    if (!window.confirm(`Delete survey for "${survey.recipientName}"?`)) return;
    try {
      await api.delete(`/customer-success/surveys/${survey._id}`);
      toast.success('Survey deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete survey.');
    }
  };

  const copyLink = (token) => {
    const url = `${window.location.origin}/feedback/${token}`;
    navigator.clipboard?.writeText(url).then(() => toast.success(`Copied: ${url}`), () => toast.info(url));
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiHeart /> Customer Success, NPS &amp; Health Score</h1>
          <p className="pro-hero-sub">Track churn risk from overdue invoices &amp; tickets, and collect live NPS/CSAT ratings.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowNew(true)}><FiPlus /> Send Survey Link</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <span className="pro-kpi-label">Net Promoter Score</span>
          <strong className="pro-kpi-val" style={{ color: (s.npsScore || 0) >= 30 ? '#059669' : (s.npsScore || 0) < 0 ? '#dc2626' : '#4f46e5' }}>{s.npsScore ?? 0}</strong>
          <span className="pro-kpi-sub">{s.npsResponses || 0} NPS responses</span>
        </div>
        <div className="pro-kpi">
          <span className="pro-kpi-label">Avg CSAT Rating</span>
          <strong className="pro-kpi-val">{s.csatAvg ? `${s.csatAvg}/5` : '—'}</strong>
          <span className="pro-kpi-sub">{s.csatResponses || 0} CSAT responses</span>
        </div>
        <div className="pro-kpi">
          <span className="pro-kpi-label">Promoters / Detractors</span>
          <strong className="pro-kpi-val">{s.promoters || 0} / {s.detractors || 0}</strong>
          <span className="pro-kpi-sub">{s.passives || 0} passives</span>
        </div>
        <div className="pro-kpi">
          <span className="pro-kpi-label">At-Risk Clients</span>
          <strong className="pro-kpi-val" style={{ color: data.atRiskCount > 0 ? '#dc2626' : '#059669' }}>{data.atRiskCount || 0}</strong>
          <span className="pro-kpi-sub">Health score below 45</span>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'health' ? 'active' : ''}`} onClick={() => setTab('health')}>Client Health ({data.health.length})</button>
        <button type="button" className={`pro-tab ${tab === 'surveys' ? 'active' : ''}`} onClick={() => setTab('surveys')}>NPS / CSAT Surveys ({data.surveys.length})</button>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Calculating health scores &amp; survey metrics...</div>
      ) : tab === 'health' ? (
        <div className="pro-card">
          {data.health.length === 0 ? (
            <div className="pro-empty">No clients found yet. Add clients to track live churn risk scores.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr><th>Client</th><th>Health Score</th><th>Risk Tier</th><th>Overdue Invoices</th><th>Open Tickets</th><th>Latest Rating</th></tr>
                </thead>
                <tbody>
                  {data.health.map((h) => (
                    <tr key={h.clientId}>
                      <td><strong>{h.name}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>{h.company || h.email || '—'}</div></td>
                      <td><strong>{h.healthScore}/100</strong></td>
                      <td><span className={`pro-badge ${h.risk === 'healthy' ? 'green' : h.risk === 'watch' ? 'amber' : 'red'}`}>{h.risk.replace('_', ' ')}</span></td>
                      <td>{h.overdueInvoices}</td>
                      <td>{h.openTickets}</td>
                      <td>{h.latestSurveyScore !== null ? h.latestSurveyScore : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="pro-card">
          {data.surveys.length === 0 ? (
            <div className="pro-empty">No feedback surveys created yet.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr><th>Recipient</th><th>Type</th><th>Score</th><th>Comment</th><th>Status</th><th>Created</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {data.surveys.map((sv) => (
                    <tr key={sv._id}>
                      <td><strong>{sv.recipientName}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>{sv.recipientEmail || '—'}</div></td>
                      <td><span className="pro-badge indigo">{sv.type.toUpperCase()}</span></td>
                      <td><strong>{sv.score !== null ? `${sv.score}/${sv.type === 'csat' ? 5 : 10}` : 'Pending'}</strong></td>
                      <td style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis' }}>{sv.comment || '—'}</td>
                      <td><span className={`pro-badge ${sv.status === 'submitted' ? 'green' : 'amber'}`}>{sv.status}</span></td>
                      <td>{formatDate(sv.createdAt)}</td>
                      <td>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => copyLink(sv.token)}><FiCopy /></button>
                          <a className="pro-btn pro-btn-ghost pro-btn-sm" href={`/feedback/${sv.token}`} target="_blank" rel="noreferrer"><FiExternalLink /></a>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => handleDelete(sv)}><FiTrash2 /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showNew && (
        <div className="pro-modal-backdrop" onClick={() => setShowNew(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="pro-modal-head">
              <h3>Create Feedback Survey Link</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowNew(false)}><FiX /></button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label>Survey Type
                <select className="pro-input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="nps">NPS (0–10 Recommendation Score)</option>
                  <option value="csat">CSAT (1–5 Support Satisfaction)</option>
                </select>
              </label>
              <label>Link to Client (optional)
                <select className="pro-input" value={form.clientId} onChange={(e) => handleClientPick(e.target.value)}>
                  <option value="">Select client...</option>
                  {(data.clients || []).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </label>
              <label>Recipient Name *<input className="pro-input" required value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} /></label>
              <label>Recipient Email<input className="pro-input" type="email" value={form.recipientEmail} onChange={(e) => setForm({ ...form, recipientEmail: e.target.value })} /></label>
              <label>Question Prompt<input className="pro-input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="How was your experience with us?" /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowNew(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Generate Link'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
