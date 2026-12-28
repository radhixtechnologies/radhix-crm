import { useCallback, useEffect, useState } from 'react';
import { FiAward, FiCopy, FiLink2, FiPlus, FiRefreshCw, FiSend, FiSlash, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const EVENT_OPTIONS = ['lead.created', 'lead.converted', 'deal.won', 'invoice.created', 'invoice.paid', 'ticket.created'];

export default function EcosystemHubPage() {
  const [tab, setTab] = useState('webhooks');
  const [data, setData] = useState({ webhooks: [], loyalty: [], dnd: [] });
  const [loading, setLoading] = useState(true);
  const [revealedSecret, setRevealedSecret] = useState('');

  const [whForm, setWhForm] = useState({ name: '', url: '', events: ['lead.created', 'deal.won', 'invoice.paid'] });
  const [loyForm, setLoyForm] = useState({ customerName: '', phone: '', initialPoints: 100 });
  const [dndForm, setDndForm] = useState({ phone: '', channel: 'all', reason: 'Customer opted out' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/ecosystem/overview');
      if (res.data?.data) setData(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load ecosystem hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addWebhook = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/ecosystem/webhooks', whForm);
      if (res.data?.data?.signingSecretOnce) setRevealedSecret(res.data.data.signingSecretOnce);
      toast.success(res.data?.message || 'Webhook added!');
      setWhForm({ name: '', url: '', events: ['lead.created', 'deal.won', 'invoice.paid'] });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const toggleWebhook = async (id) => {
    try {
      await api.patch(`/ecosystem/webhooks/${id}/toggle`);
      toast.success('Webhook status updated.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const testWebhook = async (id) => {
    try {
      const res = await api.post(`/ecosystem/webhooks/${id}/test`);
      if (res.data?.success) toast.success(res.data.message);
      else toast.warning(res.data?.message || 'Test ping non-2xx');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Test ping failed.');
    }
  };

  const addLoyalty = async (e) => {
    e.preventDefault();
    try {
      await api.post('/ecosystem/loyalty', loyForm);
      toast.success('Loyalty wallet created!');
      setLoyForm({ customerName: '', phone: '', initialPoints: 100 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const adjustPts = async (acct, type) => {
    const val = window.prompt(`${type === 'earn' ? 'Add' : 'Redeem'} points for ${acct.customerName}:`, '100');
    if (!val || !(Number(val) > 0)) return;
    try {
      const res = await api.post(`/ecosystem/loyalty/${acct._id}/adjust`, { type, points: Number(val), note: type === 'earn' ? 'Invoice reward' : 'Redeemed at checkout' });
      toast.success(res.data?.message || 'Points updated!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const addDnd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/ecosystem/dnd', dndForm);
      toast.success('Number added to DND registry!');
      setDndForm({ phone: '', channel: 'all', reason: 'Customer opted out' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const removeItem = async (url, label) => {
    if (!window.confirm(`Remove "${label}"?`)) return;
    try {
      await api.delete(url);
      toast.success(`Removed "${label}".`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const toggleEvent = (ev) => {
    setWhForm((prev) => ({
      ...prev,
      events: prev.events.includes(ev) ? prev.events.filter((x) => x !== ev) : [...prev.events, ev],
    }));
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiLink2 style={{ color: '#4f46e5' }} /> Webhooks, Loyalty Wallet &amp; DND Registry</h1>
          <p className="pro-hero-sub">Signed HTTPS outbound webhooks for Zapier/Make, customer reward points &amp; opt-out compliance.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      {revealedSecret && (
        <div className="pro-card" style={{ marginBottom: 16, borderLeft: '4px solid #10b981', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong>Copy your Webhook Signing Secret (shown once):</strong>
            <div><code>{revealedSecret}</code></div>
          </div>
          <div style={{ display: 'inline-flex', gap: 8 }}>
            <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => { navigator.clipboard.writeText(revealedSecret); toast.success('Secret copied!'); }}><FiCopy /> Copy</button>
            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setRevealedSecret('')}>Dismiss</button>
          </div>
        </div>
      )}

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'webhooks' ? 'active' : ''}`} onClick={() => setTab('webhooks')}><FiLink2 /> Outbound Webhooks ({data.webhooks.length})</button>
        <button type="button" className={`pro-tab ${tab === 'loyalty' ? 'active' : ''}`} onClick={() => setTab('loyalty')}><FiAward /> Loyalty Points ({data.loyalty.length})</button>
        <button type="button" className={`pro-tab ${tab === 'dnd' ? 'active' : ''}`} onClick={() => setTab('dnd')}><FiSlash /> DND Opt-Out ({data.dnd.length})</button>
      </div>

      {tab === 'webhooks' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {loading ? <div className="pro-empty">Loading...</div> : !data.webhooks.length ? (
              <div className="pro-empty">No outbound webhooks configured yet. Connect Zapier, Make, or n8n!</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {data.webhooks.map((w) => (
                  <div key={w._id} className="pro-kpi" style={{ display: 'grid', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <div><strong>{w.name}</strong> <span className={`pro-badge ${w.enabled !== false ? 'green' : 'slate'}`}>{w.enabled !== false ? 'active' : 'paused'}</span></div>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => testWebhook(w._id)}><FiSend /> Test</button>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => toggleWebhook(w._id)}>{w.enabled !== false ? 'Pause' : 'Enable'}</button>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeItem(`/ecosystem/webhooks/${w._id}`, w.name)}><FiTrash2 /></button>
                      </div>
                    </div>
                    <code style={{ fontSize: 12, wordBreak: 'break-all' }}>{w.url}</code>
                    <div style={{ fontSize: 11.5, opacity: 0.72 }}>Events: {(w.events || []).join(', ')} {w.lastStatusCode ? `· Last HTTP ${w.lastStatusCode}` : ''}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addWebhook} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Outbound Webhook</h3>
            <input className="pro-input" required placeholder="Endpoint Name (e.g. Zapier Lead Sync) *" value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} />
            <input className="pro-input" required type="url" placeholder="https://hooks.zapier.com/..." value={whForm.url} onChange={(e) => setWhForm({ ...whForm, url: e.target.value })} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12.5 }}>
              {EVENT_OPTIONS.map((ev) => (
                <label key={ev} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={whForm.events.includes(ev)} onChange={() => toggleEvent(ev)} /> {ev}
                </label>
              ))}
            </div>
            <button type="submit" className="pro-btn pro-btn-primary">Create Webhook</button>
          </form>
        </div>
      )}

      {tab === 'loyalty' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!data.loyalty.length ? <div className="pro-empty">No customer loyalty wallets yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Customer</th><th>Tier</th><th>Balance</th><th>Lifetime</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.loyalty.map((a) => (
                      <tr key={a._id}>
                        <td><strong>{a.customerName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{a.phone || '—'}</div></td>
                        <td><span className={`pro-badge ${a.tier === 'platinum' ? 'indigo' : a.tier === 'gold' ? 'amber' : a.tier === 'silver' ? 'sky' : 'slate'}`}>{a.tier}</span></td>
                        <td><strong>{a.pointsBalance} pts</strong></td>
                        <td style={{ fontSize: 12 }}>+{a.lifetimeEarned} / -{a.lifetimeRedeemed}</td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => adjustPts(a, 'earn')}>+ Earn</button>
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => adjustPts(a, 'redeem')}>Redeem</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addLoyalty} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Create Loyalty Wallet</h3>
            <input className="pro-input" required placeholder="Customer Name *" value={loyForm.customerName} onChange={(e) => setLoyForm({ ...loyForm, customerName: e.target.value })} />
            <input className="pro-input" placeholder="Phone Number" value={loyForm.phone} onChange={(e) => setLoyForm({ ...loyForm, phone: e.target.value })} />
            <input type="number" className="pro-input" min="0" placeholder="Welcome Bonus Points" value={loyForm.initialPoints} onChange={(e) => setLoyForm({ ...loyForm, initialPoints: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Create Wallet</button>
          </form>
        </div>
      )}

      {tab === 'dnd' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!data.dnd.length ? <div className="pro-empty">No DND / opt-out numbers registered.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Phone</th><th>Channel</th><th>Reason</th><th /></tr></thead>
                  <tbody>
                    {data.dnd.map((d) => (
                      <tr key={d._id}>
                        <td><code>{d.phone}</code></td>
                        <td><span className="pro-badge red">{d.channel}</span></td>
                        <td>{d.reason}</td>
                        <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeItem(`/ecosystem/dnd/${d._id}`, d.phone)}><FiTrash2 /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addDnd} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiSlash /> Add Opt-Out / DND Number</h3>
            <input className="pro-input" required placeholder="10-digit Phone *" value={dndForm.phone} onChange={(e) => setDndForm({ ...dndForm, phone: e.target.value })} />
            <select className="pro-select" value={dndForm.channel} onChange={(e) => setDndForm({ ...dndForm, channel: e.target.value })}>
              <option value="all">All Channels (Call + WhatsApp + SMS)</option>
              <option value="call">Calls Only</option>
              <option value="whatsapp">WhatsApp Only</option>
              <option value="sms">SMS Only</option>
            </select>
            <input className="pro-input" placeholder="Reason" value={dndForm.reason} onChange={(e) => setDndForm({ ...dndForm, reason: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-danger">Add to DND List</button>
          </form>
        </div>
      )}
    </div>
  );
}
