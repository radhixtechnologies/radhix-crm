import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiRefreshCw, FiTrash2, FiX, FiCheck } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function VendorPayablesPage() {
  const [tab, setTab] = useState('bills');
  const [data, setData] = useState({ summary: {}, vendors: [], bills: [] });
  const [loading, setLoading] = useState(true);
  const [showVendor, setShowVendor] = useState(false);
  const [showBill, setShowBill] = useState(false);
  const [vForm, setVForm] = useState({ name: '', gstin: '', pan: '', email: '', phone: '', category: 'Services', defaultTdsSection: '194C', defaultTdsRate: 2 });
  const [bForm, setBForm] = useState({ vendorId: '', vendorName: '', billNumber: '', dueDate: '', baseAmount: '', gstAmount: 0, tdsSection: '194C', tdsRate: 2, notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/vendor-payables');
      setData(res.data?.data || { summary: {}, vendors: [], bills: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load payables.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const previewTds = Math.round(((Number(bForm.baseAmount || 0) * Number(bForm.tdsRate || 0)) / 100) * 100) / 100;
  const previewNet = Math.round((Number(bForm.baseAmount || 0) + Number(bForm.gstAmount || 0) - previewTds) * 100) / 100;

  const createVendor = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/finance/vendor-payables/vendors', vForm);
      toast.success(res.data?.message || 'Vendor added!');
      setShowVendor(false);
      setVForm({ name: '', gstin: '', pan: '', email: '', phone: '', category: 'Services', defaultTdsSection: '194C', defaultTdsRate: 2 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save vendor.');
    }
  };

  const createBill = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/finance/vendor-payables/bills', bForm);
      toast.success(res.data?.message || 'Vendor bill recorded!');
      setShowBill(false);
      setBForm({ vendorId: '', vendorName: '', billNumber: '', dueDate: '', baseAmount: '', gstAmount: 0, tdsSection: '194C', tdsRate: 2, notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record bill.');
    }
  };

  const payBill = async (bill) => {
    const remaining = Math.max(0, Number(bill.netPayable || 0) - Number(bill.paidAmount || 0));
    try {
      const res = await api.post(`/finance/vendor-payables/bills/${bill._id}/pay`, { amount: remaining });
      toast.success(res.data?.message || 'Bill marked paid!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Payment failed.');
    }
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Vendor Payables, Bills &amp; TDS Tracker</h1>
          <p className="pro-hero-sub">Track accounts payable, automatic TDS deductions (194C/194J), GST ITC claimable &amp; vendor payouts.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowVendor(true)}><FiPlus /> Add Vendor</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowBill(true)}><FiPlus /> Record Bill</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><span className="pro-kpi-label">Total Payable Due</span><strong className="pro-kpi-val" style={{ color: '#dc2626' }}>{inr(s.totalPayable)}</strong><span className="pro-kpi-sub">{s.overdueCount || 0} overdue</span></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Total TDS Deducted</span><strong className="pro-kpi-val">{inr(s.totalTds)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">GST Input Credit (ITC)</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{inr(s.totalGstItc)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Active Vendors</span><strong className="pro-kpi-val">{s.vendorCount || 0}</strong></div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'bills' ? 'active' : ''}`} onClick={() => setTab('bills')}>Vendor Bills ({data.bills.length})</button>
        <button type="button" className={`pro-tab ${tab === 'vendors' ? 'active' : ''}`} onClick={() => setTab('vendors')}>Vendor Master ({data.vendors.length})</button>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading payables...</div>
      ) : tab === 'bills' ? (
        <div className="pro-card">
          {data.bills.length === 0 ? <div className="pro-empty">No vendor bills recorded yet.</div> : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead><tr><th>Bill #</th><th>Vendor</th><th>Due Date</th><th>Base</th><th>GST</th><th>TDS</th><th>Net Payable</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {data.bills.map((b) => (
                    <tr key={b._id}>
                      <td><strong>{b.billNumber}</strong></td>
                      <td>{b.vendorName}</td>
                      <td>{formatDate(b.dueDate)}</td>
                      <td>{inr(b.baseAmount)}</td>
                      <td>{inr(b.gstAmount)}</td>
                      <td>{inr(b.tdsAmount)} <small>({b.tdsRate}%)</small></td>
                      <td><strong>{inr(b.netPayable)}</strong></td>
                      <td><span className={`pro-badge ${b.status === 'paid' ? 'green' : b.status === 'partial' ? 'amber' : 'red'}`}>{b.status}</span></td>
                      <td>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {b.status !== 'paid' && <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => payBill(b)}><FiCheck /> Pay</button>}
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete bill ${b.billNumber}?`)) return; try { await api.delete(`/finance/vendor-payables/bills/${b._id}`); toast.success(`Deleted ${b.billNumber}`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="pro-card">
          {data.vendors.length === 0 ? <div className="pro-empty">No vendors added yet.</div> : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead><tr><th>Vendor</th><th>GSTIN / PAN</th><th>Category</th><th>Default TDS</th><th>Contact</th><th /></tr></thead>
                <tbody>
                  {data.vendors.map((v) => (
                    <tr key={v._id}>
                      <td><strong>{v.name}</strong></td>
                      <td>{v.gstin || '—'} / {v.pan || '—'}</td>
                      <td>{v.category}</td>
                      <td>{v.defaultTdsSection} ({v.defaultTdsRate}%)</td>
                      <td>{v.phone || v.email || '—'}</td>
                      <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete vendor "${v.name}"?`)) return; try { await api.delete(`/finance/vendor-payables/vendors/${v._id}`); toast.success(`Deleted "${v.name}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {showVendor && (
        <div className="pro-modal-backdrop" onClick={() => setShowVendor(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={createVendor}>
            <div className="pro-modal-head"><h3>Add Vendor</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowVendor(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Vendor Name *<input className="pro-input" required value={vForm.name} onChange={(e) => setVForm({ ...vForm, name: e.target.value })} /></label>
              <label className="pro-field">Category<input className="pro-input" value={vForm.category} onChange={(e) => setVForm({ ...vForm, category: e.target.value })} /></label>
              <label className="pro-field">GSTIN<input className="pro-input" value={vForm.gstin} onChange={(e) => setVForm({ ...vForm, gstin: e.target.value })} /></label>
              <label className="pro-field">PAN<input className="pro-input" value={vForm.pan} onChange={(e) => setVForm({ ...vForm, pan: e.target.value })} /></label>
              <label className="pro-field">TDS Section<input className="pro-input" value={vForm.defaultTdsSection} onChange={(e) => setVForm({ ...vForm, defaultTdsSection: e.target.value })} /></label>
              <label className="pro-field">Default TDS %<input className="pro-input" type="number" min="0" max="30" step="0.5" value={vForm.defaultTdsRate} onChange={(e) => setVForm({ ...vForm, defaultTdsRate: e.target.value })} /></label>
              <label className="pro-field">Phone<input className="pro-input" value={vForm.phone} onChange={(e) => setVForm({ ...vForm, phone: e.target.value })} /></label>
              <label className="pro-field">Email<input className="pro-input" type="email" value={vForm.email} onChange={(e) => setVForm({ ...vForm, email: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowVendor(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Vendor</button>
            </div>
          </form>
        </div>
      )}

      {showBill && (
        <div className="pro-modal-backdrop" onClick={() => setShowBill(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={createBill}>
            <div className="pro-modal-head"><h3>Record Vendor Bill</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowBill(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Select Vendor
                <select className="pro-select" value={bForm.vendorId} onChange={(e) => {
                  const v = data.vendors.find((x) => x._id === e.target.value);
                  setBForm({ ...bForm, vendorId: e.target.value, vendorName: v?.name || '', tdsSection: v?.defaultTdsSection || '194C', tdsRate: v?.defaultTdsRate ?? 2 });
                }}>
                  <option value="">Manual entry...</option>
                  {data.vendors.map((v) => <option key={v._id} value={v._id}>{v.name}</option>)}
                </select>
              </label>
              <label className="pro-field">Vendor Name *<input className="pro-input" required value={bForm.vendorName} onChange={(e) => setBForm({ ...bForm, vendorName: e.target.value })} /></label>
              <label className="pro-field">Bill Number *<input className="pro-input" required value={bForm.billNumber} onChange={(e) => setBForm({ ...bForm, billNumber: e.target.value })} /></label>
              <label className="pro-field">Due Date *<input className="pro-input" type="date" required value={bForm.dueDate} onChange={(e) => setBForm({ ...bForm, dueDate: e.target.value })} /></label>
              <label className="pro-field">Base Amount (₹) *<input className="pro-input" type="number" min="1" required value={bForm.baseAmount} onChange={(e) => setBForm({ ...bForm, baseAmount: e.target.value })} /></label>
              <label className="pro-field">GST Amount (₹)<input className="pro-input" type="number" min="0" value={bForm.gstAmount} onChange={(e) => setBForm({ ...bForm, gstAmount: e.target.value })} /></label>
              <label className="pro-field">TDS %<input className="pro-input" type="number" min="0" max="30" step="0.5" value={bForm.tdsRate} onChange={(e) => setBForm({ ...bForm, tdsRate: e.target.value })} /></label>
              <label className="pro-field">TDS Section<input className="pro-input" value={bForm.tdsSection} onChange={(e) => setBForm({ ...bForm, tdsSection: e.target.value })} /></label>
            </div>
            <div style={{ marginTop: 12, padding: 12, borderRadius: 10, background: 'rgba(79,70,229,0.08)', fontSize: 13 }}>
              TDS Deduction: <strong>{inr(previewTds)}</strong> · Net Payable: <strong>{inr(previewNet)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowBill(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Bill</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
