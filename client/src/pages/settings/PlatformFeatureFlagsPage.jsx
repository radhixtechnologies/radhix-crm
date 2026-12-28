import { useCallback, useEffect, useState } from 'react';
import { FiToggleRight, FiPlus, FiRefreshCw, FiTrash2, FiVolume2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function PlatformFeatureFlagsPage() {
  const [tab, setTab] = useState('flags');
  const [flags, setFlags] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [flagForm, setFlagForm] = useState({ key: '', label: '', description: '', allowedPlans: '', enabledGlobally: false });
  const [bcForm, setBcForm] = useState({ title: '', message: '', severity: 'info', ctaLabel: '', ctaUrl: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [fRes, bRes] = await Promise.all([api.get('/platform-admin/flags'), api.get('/platform-admin/broadcasts')]);
      setFlags(fRes.data?.data || []);
      setBroadcasts(bRes.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load platform controls.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addFlag = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/platform-admin/flags', {
        ...flagForm,
        allowedPlans: flagForm.allowedPlans.split(',').map((s) => s.trim()).filter(Boolean),
      });
      toast.success(res.data?.message || 'Flag created!');
      setFlagForm({ key: '', label: '', description: '', allowedPlans: '', enabledGlobally: false });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create flag.');
    }
  };

  const toggleFlag = async (flag) => {
    try {
      const res = await api.patch(`/platform-admin/flags/${flag._id}`, { enabledGlobally: !flag.enabledGlobally });
      toast.success(res.data?.message || 'Flag updated.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update flag.');
    }
  };

  const addBroadcast = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/platform-admin/broadcasts', bcForm);
      toast.success(res.data?.message || 'Broadcast published!');
      setBcForm({ title: '', message: '', severity: 'info', ctaLabel: '', ctaUrl: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to publish broadcast.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiToggleRight /> Feature Flags &amp; Release Broadcasts</h1>
          <p className="pro-hero-sub">Roll out beta modules by plan without redeploying and publish live platform announcements.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'flags' ? 'active' : ''}`} onClick={() => setTab('flags')}><FiToggleRight /> Feature Flags ({flags.length})</button>
        <button type="button" className={`pro-tab ${tab === 'broadcasts' ? 'active' : ''}`} onClick={() => setTab('broadcasts')}><FiVolume2 /> Broadcasts ({broadcasts.length})</button>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading platform controls...</div>
      ) : tab === 'flags' ? (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {flags.length === 0 ? <div className="pro-empty">No feature flags created yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Key</th><th>Label</th><th>Plans</th><th>Status</th><th>Actions</th></tr></thead>
                  <tbody>
                    {flags.map((f) => (
                      <tr key={f._id}>
                        <td><code>{f.key}</code></td>
                        <td><strong>{f.label}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>{f.description || '—'}</div></td>
                        <td>{(f.allowedPlans || []).join(', ') || 'All/Global'}</td>
                        <td><span className={`pro-badge ${f.enabledGlobally ? 'green' : 'slate'}`}>{f.enabledGlobally ? 'ON' : 'OFF'}</span></td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => toggleFlag(f)}>{f.enabledGlobally ? 'Disable' : 'Enable'}</button>
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete flag "${f.key}"?`)) return; try { await api.delete(`/platform-admin/flags/${f._id}`); toast.success(`Deleted "${f.key}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addFlag} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Create Feature Flag</h3>
            <input className="pro-input" required placeholder="Key (e.g. ai_voice_v2)" value={flagForm.key} onChange={(e) => setFlagForm({ ...flagForm, key: e.target.value })} />
            <input className="pro-input" required placeholder="Display Label" value={flagForm.label} onChange={(e) => setFlagForm({ ...flagForm, label: e.target.value })} />
            <input className="pro-input" placeholder="Short Description" value={flagForm.description} onChange={(e) => setFlagForm({ ...flagForm, description: e.target.value })} />
            <input className="pro-input" placeholder="Allowed plans (pro, enterprise)" value={flagForm.allowedPlans} onChange={(e) => setFlagForm({ ...flagForm, allowedPlans: e.target.value })} />
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
              <input type="checkbox" checked={flagForm.enabledGlobally} onChange={(e) => setFlagForm({ ...flagForm, enabledGlobally: e.target.checked })} /> Enable globally right away
            </label>
            <button type="submit" className="pro-btn pro-btn-primary">Create Flag</button>
          </form>
        </div>
      ) : (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {broadcasts.length === 0 ? <div className="pro-empty">No platform broadcasts published yet.</div> : (
              <div style={{ display: 'grid', gap: 10 }}>
                {broadcasts.map((b) => (
                  <div key={b._id} className="pro-kpi" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <strong>{b.title}</strong>
                        <span className={`pro-badge ${b.severity === 'urgent' ? 'red' : b.severity === 'warning' ? 'amber' : b.severity === 'success' ? 'green' : 'indigo'}`}>{b.severity}</span>
                        <span className={`pro-badge ${b.isActive ? 'green' : 'slate'}`}>{b.isActive ? 'active' : 'paused'}</span>
                      </div>
                      <p style={{ margin: '6px 0 2px', fontSize: 13, opacity: 0.85 }}>{b.message}</p>
                      <span style={{ fontSize: 11.5, opacity: 0.65 }}>Created {formatDate(b.createdAt)}</span>
                    </div>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={async () => { try { await api.patch(`/platform-admin/broadcasts/${b._id}/toggle`); toast.success('Broadcast updated'); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Update failed.'); } }}>{b.isActive ? 'Pause' : 'Resume'}</button>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete "${b.title}"?`)) return; try { await api.delete(`/platform-admin/broadcasts/${b._id}`); toast.success(`Deleted "${b.title}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addBroadcast} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiVolume2 /> Publish Broadcast</h3>
            <input className="pro-input" required placeholder="Headline *" value={bcForm.title} onChange={(e) => setBcForm({ ...bcForm, title: e.target.value })} />
            <textarea className="pro-textarea" rows={3} required placeholder="Announcement text *" value={bcForm.message} onChange={(e) => setBcForm({ ...bcForm, message: e.target.value })} />
            <select className="pro-select" value={bcForm.severity} onChange={(e) => setBcForm({ ...bcForm, severity: e.target.value })}>
              <option value="info">Info</option>
              <option value="success">New Feature</option>
              <option value="warning">Maintenance</option>
              <option value="urgent">Urgent Alert</option>
            </select>
            <input className="pro-input" placeholder="CTA Label (optional)" value={bcForm.ctaLabel} onChange={(e) => setBcForm({ ...bcForm, ctaLabel: e.target.value })} />
            <input className="pro-input" placeholder="CTA URL (optional)" value={bcForm.ctaUrl} onChange={(e) => setBcForm({ ...bcForm, ctaUrl: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Publish Broadcast</button>
          </form>
        </div>
      )}
    </div>
  );
}
