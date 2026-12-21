import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiGrid,
  FiZap,
  FiSearch,
  FiCopy,
  FiCheckCircle,
  FiTrash2,
  FiSend,
  FiPlus,
  FiX,
  FiCode,
  FiLock,
  FiRefreshCw,
} from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const EVENT_OPTIONS = [
  'lead.created',
  'lead.converted',
  'deal.won',
  'invoice.created',
  'invoice.paid',
  'ticket.created',
  '*',
];

export default function IntegrationMarketplace() {
  const [tab, setTab] = useState('catalog');
  const [catalog, setCatalog] = useState([]);
  const [webhooks, setWebhooks] = useState([]);
  const [category, setCategory] = useState('All');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState(null);
  const [configValues, setConfigValues] = useState({});
  const [secretValues, setSecretValues] = useState({});
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [revealedSecret, setRevealedSecret] = useState('');

  const [showAddWh, setShowAddWh] = useState(false);
  const [whForm, setWhForm] = useState({ name: '', url: '', events: ['lead.created', 'deal.won'] });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/marketplace');
      setCatalog(res.data?.catalog || []);
      setWebhooks(res.data?.outboundWebhooks || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load marketplace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const categories = ['All', ...Array.from(new Set(catalog.map((c) => c.category)))];
  const filtered = catalog.filter((c) => {
    const matchCat = category === 'All' || c.category === category;
    const q = query.trim().toLowerCase();
    const matchQ = !q || c.name.toLowerCase().includes(q) || c.summary.toLowerCase().includes(q) || c.category.toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const openConnector = (item) => {
    setSelected(item);
    setConfigValues(item.config || {});
    setSecretValues({});
    setEnabled(item.enabled !== false ? true : item.status === 'not_connected');
    setRevealedSecret('');
  };

  const handleSaveConnector = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await api.put(`/marketplace/connectors/${selected.id}`, {
        enabled,
        config: configValues,
        secrets: secretValues,
      });
      if (res.data?.inboundSecretOnce) {
        setRevealedSecret(res.data.inboundSecretOnce);
      }
      toast.success(`${selected.name} credentials encrypted & saved!`);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save connector');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnector = async () => {
    if (!selected) return;
    setTesting(true);
    try {
      const res = await api.post(`/marketplace/connectors/${selected.id}/test`);
      if (res.data?.success) toast.success(res.data.message);
      else toast.error(res.data?.message || 'Test failed');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Test failed');
    } finally {
      setTesting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!selected || !window.confirm(`Disconnect ${selected.name} and erase saved API keys?`)) return;
    try {
      await api.delete(`/marketplace/connectors/${selected.id}`);
      toast.success('Connector disconnected');
      setSelected(null);
      loadAll();
    } catch {
      toast.error('Disconnect failed');
    }
  };

  const handleCreateWebhook = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/marketplace/webhooks', whForm);
      if (res.data?.signingSecretOnce) {
        setRevealedSecret(res.data.signingSecretOnce);
      }
      toast.success('Outbound webhook created!');
      setShowAddWh(false);
      setWhForm({ name: '', url: '', events: ['lead.created', 'deal.won'] });
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not create webhook');
    }
  };

  const handleTestWebhook = async (id) => {
    try {
      const res = await api.post(`/marketplace/webhooks/${id}/test`);
      if (res.data?.success) toast.success(res.data.message);
      else toast.error(res.data?.message || 'Delivery failed');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Delivery failed');
    }
  };

  const handleDeleteWebhook = async (id) => {
    if (!window.confirm('Delete this outbound webhook?')) return;
    try {
      await api.delete(`/marketplace/webhooks/${id}`);
      toast.success('Webhook removed');
      loadAll();
    } catch {
      toast.error('Delete failed');
    }
  };

  const connectedCount = catalog.filter((c) => c.status === 'connected').length;

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiGrid style={{ color: '#4f46e5' }} /> Plug-and-Play Integration Marketplace</h1>
          <p className="pro-hero-sub">Drop in your API keys once (AES-256-GCM encrypted) for Slack, Sheets, Google Ads, 99acres, Exotel, Twilio, Shopify, Stripe, OpenAI, Gemini &amp; Zapier.</p>
        </div>
        <div className="pro-actions">
          <Link to="/developers" className="pro-btn pro-btn-ghost"><FiCode /> API Docs</Link>
          <button type="button" className="pro-btn pro-btn-primary" onClick={loadAll}><FiRefreshCw /> Refresh</button>
        </div>
      </div>

      {revealedSecret && (
        <div className="pro-card" style={{ marginBottom: 16, borderColor: '#fbbf24', background: '#fffbeb', color: '#92400e', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <strong>Copy your one-time Secret Key (won&apos;t be shown again):</strong>
            <div style={{ fontFamily: 'monospace', fontSize: 13, marginTop: 4, wordBreak: 'break-all' }}>{revealedSecret}</div>
          </div>
          <div className="pro-actions" style={{ gap: 6 }}>
            <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => { navigator.clipboard.writeText(revealedSecret); toast.success('Secret copied!'); }}>
              <FiCopy /> Copy
            </button>
            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setRevealedSecret('')}>Dismiss</button>
          </div>
        </div>
      )}

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiGrid /> Available Connectors</div>
          <div className="pro-kpi-val">{catalog.length}</div>
          <div className="pro-kpi-sub">All AES-256-GCM encrypted</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiCheckCircle style={{ color: '#059669' }} /> Active Connections</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>{connectedCount}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiZap style={{ color: '#7c3aed' }} /> Outbound Webhooks</div>
          <div className="pro-kpi-val">{webhooks.length}</div>
          <div className="pro-kpi-sub">Zapier / Make.com / n8n</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiLock /> Encryption</div>
          <div className="pro-kpi-val" style={{ fontSize: 18 }}>AES-256-GCM</div>
          <div className="pro-kpi-sub">SSRF-guarded outbound</div>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'catalog' ? 'active' : ''}`} onClick={() => setTab('catalog')}>
          <FiGrid /> Apps &amp; API Connectors ({catalog.length})
        </button>
        <button type="button" className={`pro-tab ${tab === 'webhooks' ? 'active' : ''}`} onClick={() => setTab('webhooks')}>
          <FiZap /> Zapier / Make Outbound Webhooks ({webhooks.length})
        </button>
      </div>

      {tab === 'catalog' && (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {categories.map((cat) => (
                <button key={cat} type="button" className={`pro-btn pro-btn-sm ${category === cat ? 'pro-btn-primary' : 'pro-btn-ghost'}`} onClick={() => setCategory(cat)}>
                  {cat}
                </button>
              ))}
            </div>
            <div style={{ position: 'relative', minWidth: 230 }}>
              <FiSearch style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input className="pro-input" style={{ paddingLeft: 32 }} placeholder="Search integrations..." value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>

          {loading ? (
            <div className="pro-card pro-empty">Loading integration catalog...</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(275px, 1fr))', gap: 14 }}>
              {filtered.map((item) => (
                <div key={item.id} className="pro-card" style={{ marginTop: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <span className="pro-badge sky" style={{ marginBottom: 6 }}>{item.category}</span>
                      <h3 style={{ margin: 0, fontSize: 16 }}>{item.name}</h3>
                    </div>
                    <span className={`pro-badge ${item.status === 'connected' ? 'green' : item.status === 'configured' ? 'amber' : 'slate'}`}>
                      {item.status === 'connected' ? 'Live' : item.status === 'configured' ? 'Paused' : 'Setup'}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: '#64748b', lineHeight: 1.5, flex: 1 }}>{item.summary}</p>
                  {item.lastTestMessage && (
                    <div style={{ fontSize: 11.5, color: item.lastTestStatus === 'ok' ? '#059669' : '#dc2626' }}>
                      {item.lastTestMessage}
                    </div>
                  )}
                  <button type="button" className={`pro-btn pro-btn-sm ${item.status === 'connected' ? 'pro-btn-ghost' : 'pro-btn-primary'}`} onClick={() => openConnector(item)}>
                    {item.status === 'connected' ? 'Manage Keys' : 'Connect API'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'webhooks' && (
        <div className="pro-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 16 }}>HMAC-SHA256 Signed Outbound Webhooks</h3>
              <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>Connect Zapier, Make.com, n8n, Pabbly Connect, or any custom ERP endpoint.</p>
            </div>
            <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => setShowAddWh(true)}>
              <FiPlus /> Add Webhook
            </button>
          </div>
          {webhooks.length === 0 ? (
            <div className="pro-empty">No outbound webhooks configured yet. Click <strong>Add Webhook</strong> to connect Zapier/Make/n8n.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Target URL</th>
                    <th>Events</th>
                    <th>Deliveries</th>
                    <th>Last Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {webhooks.map((w) => (
                    <tr key={w._id}>
                      <td><strong>{w.name}</strong><div style={{ fontSize: 11, color: '#64748b' }}>Secret: {w.secretPrefix}•••</div></td>
                      <td style={{ fontSize: 12, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>{w.url}</td>
                      <td>{(w.events || []).map((ev) => <span key={ev} className="pro-badge indigo" style={{ marginRight: 4, marginBottom: 2 }}>{ev}</span>)}</td>
                      <td><span style={{ color: '#059669' }}>{w.successCount || 0} ok</span> / <span style={{ color: '#dc2626' }}>{w.failureCount || 0} fail</span></td>
                      <td>{w.lastStatusCode ? <span className={`pro-badge ${w.lastStatusCode < 300 ? 'green' : 'red'}`}>HTTP {w.lastStatusCode}</span> : '—'}</td>
                      <td>
                        <div className="pro-actions" style={{ gap: 6 }}>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => handleTestWebhook(w._id)}><FiSend /> Test</button>
                          <button type="button" className="pro-btn pro-btn-danger pro-btn-sm" onClick={() => handleDeleteWebhook(w._id)}><FiTrash2 /></button>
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

      {selected && (
        <div className="pro-modal-backdrop" onClick={() => setSelected(null)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Connect {selected.name}</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setSelected(null)}><FiX /></button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64748b' }}>{selected.docsHint}</p>

            {selected.mode === 'inbound' && selected.inboundWebhookUrl && (
              <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 12, padding: 12, marginBottom: 14 }}>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Inbound Webhook URL</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <code style={{ fontSize: 11.5, wordBreak: 'break-all', flex: 1 }}>{selected.inboundWebhookUrl}</code>
                  <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => { navigator.clipboard.writeText(selected.inboundWebhookUrl); toast.success('Webhook URL copied!'); }}>
                    <FiCopy />
                  </button>
                </div>
                {selected.inboundSecretPrefix && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
                    Active secret prefix: <code>{selected.inboundSecretPrefix}•••</code> (pass as <code>?secret=...</code> or header <code>x-connector-secret</code>)
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSaveConnector} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700 }}>
                <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                Active / Enabled
              </label>
              {selected.fields.map((f) => {
                const isSecret = f.type === 'secret';
                const alreadySet = isSecret && (selected.configuredSecretKeys || []).includes(f.key);
                return (
                  <div key={f.key} className="pro-field">
                    <label>{f.label} {alreadySet && <span className="pro-badge green">Saved</span>}</label>
                    <input
                      type={isSecret ? 'password' : 'text'}
                      className="pro-input"
                      placeholder={alreadySet ? '•••••••• (leave blank to keep existing)' : f.placeholder}
                      value={isSecret ? (secretValues[f.key] || '') : (configValues[f.key] || '')}
                      onChange={(e) => {
                        if (isSecret) setSecretValues((p) => ({ ...p, [f.key]: e.target.value }));
                        else setConfigValues((p) => ({ ...p, [f.key]: e.target.value }));
                      }}
                    />
                  </div>
                );
              })}
              <div className="pro-actions" style={{ justifyContent: 'space-between', marginTop: 6 }}>
                <div>
                  {selected.status !== 'not_connected' && (
                    <button type="button" className="pro-btn pro-btn-danger pro-btn-sm" onClick={handleDisconnect}><FiTrash2 /> Disconnect</button>
                  )}
                </div>
                <div className="pro-actions" style={{ gap: 8 }}>
                  {selected.status !== 'not_connected' && (
                    <button type="button" className="pro-btn pro-btn-ghost" onClick={handleTestConnector} disabled={testing}>
                      <FiSend /> {testing ? 'Testing...' : 'Test Connection'}
                    </button>
                  )}
                  <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>
                    {saving ? 'Encrypting...' : 'Save & Encrypt'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAddWh && (
        <div className="pro-modal-backdrop" onClick={() => setShowAddWh(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Add Outbound Webhook</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowAddWh(false)}><FiX /></button>
            </div>
            <form onSubmit={handleCreateWebhook} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-field">
                <label>Webhook Name *</label>
                <input className="pro-input" required placeholder="e.g. Zapier Sales Sheet" value={whForm.name} onChange={(e) => setWhForm((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Destination HTTPS URL *</label>
                <input type="url" className="pro-input" required placeholder="https://hooks.zapier.com/hooks/catch/..." value={whForm.url} onChange={(e) => setWhForm((p) => ({ ...p, url: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Trigger Events</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {EVENT_OPTIONS.map((ev) => {
                    const active = whForm.events.includes(ev);
                    return (
                      <label key={ev} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, padding: '5px 10px', borderRadius: 8, border: '1px solid #cbd5e1', background: active ? '#eef2ff' : '#fff', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => setWhForm((p) => ({
                            ...p,
                            events: active ? p.events.filter((x) => x !== ev) : [...p.events, ev],
                          }))}
                        />
                        {ev}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowAddWh(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary">Create Webhook</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
