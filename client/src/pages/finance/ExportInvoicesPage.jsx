import { useCallback, useEffect, useState } from 'react';
import { FiCheck, FiGlobe, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
const CURRENCY_SYM = { USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$', AUD: 'A$' };

export default function ExportInvoicesPage() {
  const [data, setData] = useState({ items: [], summary: { count: 0, totalInr: 0, paidInr: 0 } });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    clientName: '',
    clientCountry: 'USA',
    currency: 'USD',
    exchangeRate: 84,
    foreignAmount: '',
    supplyType: 'lut_zero_rated',
    lutNumber: '',
    portCode: '',
    shippingBillNo: '',
    description: 'Export of Software & Consulting Services',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/phase3/export-invoices');
      if (res.data?.data) setData(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load export invoices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/phase3/export-invoices', form);
      toast.success(res.data?.message || 'Export invoice created!');
      setForm({ ...form, clientName: '', foreignAmount: '', lutNumber: '', portCode: '', shippingBillNo: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const markPaid = async (id) => {
    try {
      await api.patch(`/phase3/export-invoices/${id}/status`, { status: 'paid' });
      toast.success('Export invoice marked paid!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const remove = async (id, num) => {
    if (!window.confirm(`Delete ${num}?`)) return;
    try {
      await api.delete(`/phase3/export-invoices/${id}`);
      toast.success(`Deleted ${num}.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const previewInr = Math.round((Number(form.foreignAmount) || 0) * (Number(form.exchangeRate) || 0));

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiGlobe style={{ color: '#4f46e5' }} /> Multi-Currency &amp; Export Invoices (LUT)</h1>
          <p className="pro-hero-sub">Bill international clients in USD / EUR / GBP / AED with zero-rated GST LUT tracking and INR conversion.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><div className="pro-kpi-label">Export Invoices</div><div className="pro-kpi-val">{data.summary.count}</div></div>
        <div className="pro-kpi"><div className="pro-kpi-label">Total Billed (INR Eq.)</div><div className="pro-kpi-val" style={{ color: '#4f46e5' }}>{inr(data.summary.totalInr)}</div></div>
        <div className="pro-kpi"><div className="pro-kpi-label">Collected (INR Eq.)</div><div className="pro-kpi-val" style={{ color: '#059669' }}>{inr(data.summary.paidInr)}</div></div>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          {loading ? <div className="pro-empty">Loading...</div> : !data.items.length ? (
            <div className="pro-empty">No export invoices created yet.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead><tr><th>Invoice</th><th>Client / Country</th><th>Foreign Amt</th><th>INR Eq.</th><th>LUT / Mode</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {data.items.map((inv) => (
                    <tr key={inv._id}>
                      <td><strong>{inv.invoiceNumber}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{formatDate(inv.issueDate)}</div></td>
                      <td><strong>{inv.clientName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{inv.clientCountry}</div></td>
                      <td><strong>{CURRENCY_SYM[inv.currency] || `${inv.currency} `}{Number(inv.foreignAmount).toLocaleString()}</strong><div style={{ fontSize: 11, opacity: 0.7 }}>@ ₹{inv.exchangeRate}</div></td>
                      <td><strong>{inr(inv.inrEquivalent)}</strong></td>
                      <td><span className={`pro-badge ${inv.supplyType === 'lut_zero_rated' ? 'green' : 'amber'}`}>{inv.supplyType === 'lut_zero_rated' ? 'LUT 0%' : 'IGST Paid'}</span><div style={{ fontSize: 11, opacity: 0.7 }}>{inv.lutNumber || inv.portCode || '—'}</div></td>
                      <td><span className={`pro-badge ${inv.status === 'paid' ? 'green' : 'indigo'}`}>{inv.status}</span></td>
                      <td>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {inv.status !== 'paid' && <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => markPaid(inv._id)}><FiCheck /></button>}
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => remove(inv._id, inv.invoiceNumber)}><FiTrash2 /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form className="pro-card" onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Create Export Invoice</h3>
          <input className="pro-input" required placeholder="Client Name *" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
          <div className="pro-form-grid">
            <input className="pro-input" placeholder="Country" value={form.clientCountry} onChange={(e) => setForm({ ...form, clientCountry: e.target.value })} />
            <select className="pro-select" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
              {['USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="pro-form-grid">
            <input type="number" step="0.01" required min="1" className="pro-input" placeholder={`Amount (${form.currency}) *`} value={form.foreignAmount} onChange={(e) => setForm({ ...form, foreignAmount: e.target.value })} />
            <input type="number" step="0.01" required min="0.1" className="pro-input" placeholder="Rate to INR" value={form.exchangeRate} onChange={(e) => setForm({ ...form, exchangeRate: e.target.value })} />
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: '#059669' }}>INR Equivalent Preview: {inr(previewInr)}</div>
          <select className="pro-select" value={form.supplyType} onChange={(e) => setForm({ ...form, supplyType: e.target.value })}>
            <option value="lut_zero_rated">Zero-Rated Export under LUT (0% GST)</option>
            <option value="igst_paid">Export with IGST Paid (18%)</option>
          </select>
          <div className="pro-form-grid">
            <input className="pro-input" placeholder="LUT / Bond Number" value={form.lutNumber} onChange={(e) => setForm({ ...form, lutNumber: e.target.value })} />
            <input className="pro-input" placeholder="Port Code (e.g. INBOM4)" value={form.portCode} onChange={(e) => setForm({ ...form, portCode: e.target.value })} />
          </div>
          <textarea className="pro-textarea" rows={2} placeholder="Service / Goods Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button type="submit" className="pro-btn pro-btn-primary">Create Export Invoice</button>
        </form>
      </div>
    </div>
  );
}
