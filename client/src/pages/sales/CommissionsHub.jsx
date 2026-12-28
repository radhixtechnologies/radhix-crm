import { useCallback, useEffect, useState } from 'react';
import { FiDollarSign, FiPlus, FiRefreshCw, FiZap, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function CommissionsHub() {
  const [data, setData] = useState({ summary: {}, rules: [], entries: [] });
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [showRule, setShowRule] = useState(false);
  const [form, setForm] = useState({ name: '', appliesTo: 'sales', triggerOn: 'deal_won', ratePercent: 5, minAmount: 0, flatBonus: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/commissions/overview');
      setData(res.data?.data || { summary: {}, rules: [], entries: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load commissions.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveRule = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/commissions/rules', form);
      toast.success(res.data?.message || 'Rule created!');
      setShowRule(false);
      setForm({ name: '', appliesTo: 'sales', triggerOn: 'deal_won', ratePercent: 5, minAmount: 0, flatBonus: 0 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save rule.');
    }
  };

  const handleScan = async () => {
    setScanning(true);
    try {
      const res = await api.post('/commissions/calculate');
      toast.success(res.data?.message || 'Commission scan completed!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Commission scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const setStatus = async (entryId, status) => {
    try {
      const res = await api.patch(`/commissions/entries/${entryId}/status`, { status });
      toast.success(res.data?.message || 'Updated!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiDollarSign /> Sales &amp; Freelancer Commissions</h1>
          <p className="pro-hero-sub">Rule-based incentive slabs auto-calculated from Won Deals &amp; Paid Invoices with payout ledger.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-emerald" disabled={scanning} onClick={handleScan}><FiZap /> {scanning ? 'Scanning...' : 'Calculate Payouts'}</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowRule(true)}><FiPlus /> New Slab Rule</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><span className="pro-kpi-label">Total Accrued</span><strong className="pro-kpi-val">{inr(s.accrued)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Approved Pending Payout</span><strong className="pro-kpi-val" style={{ color: '#d97706' }}>{inr(s.approved)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Paid Out</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{inr(s.paid)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Active Rules</span><strong className="pro-kpi-val">{s.rulesCount || 0}</strong></div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Commission Rules</h3>
        {data.rules.length === 0 ? <div className="pro-empty">No commission rules created yet.</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            {data.rules.map((r) => (
              <div key={r._id} className="pro-kpi" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{r.name}</strong>
                  <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete "${r.name}"?`)) return; try { await api.delete(`/commissions/rules/${r._id}`); toast.success(`Deleted "${r.name}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                </div>
                <div style={{ fontSize: 20, fontWeight: 800, color: '#4f46e5' }}>{r.ratePercent}% {r.flatBonus ? `+ ${inr(r.flatBonus)}` : ''}</div>
                <div style={{ fontSize: 12, opacity: 0.72 }}>{r.appliesTo} · on {r.triggerOn.replace('_', ' ')} · min {inr(r.minAmount)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pro-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Payout Ledger</h3>
        {loading ? <div className="pro-empty">Loading ledger...</div> : data.entries.length === 0 ? (
          <div className="pro-empty">No entries yet. Click &quot;Calculate Payouts&quot; after adding a slab rule.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Earner</th><th>Type</th><th>Reference</th><th>Base Amt</th><th>Commission</th><th>Status</th><th>Date</th><th>Actions</th></tr></thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e._id}>
                    <td><strong>{e.earnerName}</strong></td>
                    <td><span className="pro-badge indigo">{e.earnerType}</span></td>
                    <td>{e.referenceLabel}</td>
                    <td>{inr(e.baseAmount)}</td>
                    <td><strong>{inr(e.commissionAmount)}</strong></td>
                    <td><span className={`pro-badge ${e.status === 'paid' ? 'green' : e.status === 'approved' ? 'amber' : 'slate'}`}>{e.status}</span></td>
                    <td>{formatDate(e.paidAt || e.createdAt)}</td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {e.status === 'accrued' && <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setStatus(e._id, 'approved')}>Approve</button>}
                        {e.status !== 'paid' && <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => setStatus(e._id, 'paid')}>Mark Paid</button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showRule && (
        <div className="pro-modal-backdrop" onClick={() => setShowRule(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSaveRule}>
            <div className="pro-modal-head"><h3>New Commission Slab Rule</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowRule(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Rule Name *<input className="pro-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Standard 5% Closer" /></label>
              <label className="pro-field">Applies To
                <select className="pro-select" value={form.appliesTo} onChange={(e) => setForm({ ...form, appliesTo: e.target.value })}>
                  <option value="sales">Sales Team</option>
                  <option value="freelancer">Freelancers</option>
                  <option value="all">All</option>
                </select>
              </label>
              <label className="pro-field">Trigger Event
                <select className="pro-select" value={form.triggerOn} onChange={(e) => setForm({ ...form, triggerOn: e.target.value })}>
                  <option value="deal_won">Deal Won</option>
                  <option value="invoice_paid">Invoice Paid</option>
                </select>
              </label>
              <label className="pro-field">Commission % *<input className="pro-input" type="number" min="0" max="100" step="0.25" required value={form.ratePercent} onChange={(e) => setForm({ ...form, ratePercent: e.target.value })} /></label>
              <label className="pro-field">Min Deal/Inv ₹<input className="pro-input" type="number" min="0" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></label>
              <label className="pro-field">Flat Bonus ₹<input className="pro-input" type="number" min="0" value={form.flatBonus} onChange={(e) => setForm({ ...form, flatBonus: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowRule(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Rule</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
