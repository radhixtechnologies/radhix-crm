import { useCallback, useEffect, useState } from 'react';
import { FiCheckCircle, FiPlus, FiRefreshCw, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function RfqComparisonPage() {
  const [rfqs, setRfqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [quoteTarget, setQuoteTarget] = useState(null);
  const [rfqForm, setRfqForm] = useState({ title: '', itemName: '', quantity: 10, neededBy: '' });
  const [qForm, setQForm] = useState({ vendorName: '', vendorEmail: '', unitPrice: '', taxRate: 18, deliveryDays: 7, terms: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/rfq');
      setRfqs(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load RFQs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createRfq = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/finance/rfq', { ...rfqForm, quantity: Number(rfqForm.quantity) });
      toast.success(res.data?.message || 'RFQ created!');
      setShowNew(false);
      setRfqForm({ title: '', itemName: '', quantity: 10, neededBy: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create RFQ.');
    }
  };

  const addQuote = async (e) => {
    e.preventDefault();
    if (!quoteTarget) return;
    try {
      const res = await api.post(`/finance/rfq/${quoteTarget._id}/quotes`, {
        ...qForm,
        unitPrice: Number(qForm.unitPrice),
        taxRate: Number(qForm.taxRate),
        deliveryDays: Number(qForm.deliveryDays),
      });
      toast.success(res.data?.message || 'Vendor quote added!');
      setQuoteTarget(null);
      setQForm({ vendorName: '', vendorEmail: '', unitPrice: '', taxRate: 18, deliveryDays: 7, terms: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to add vendor quote.');
    }
  };

  const award = async (rfq, quote) => {
    if (!window.confirm(`Award "${rfq.title}" to ${quote.vendorName} (${inr(quote.totalAmount)}) and auto-generate a Purchase Order?`)) return;
    try {
      const res = await api.post(`/finance/rfq/${rfq._id}/award/${quote._id}`);
      toast.success(res.data?.message || 'Purchase Order generated!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to award quote.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Procurement &amp; Vendor RFQ Comparison</h1>
          <p className="pro-hero-sub">Collect competing vendor quotes side-by-side &amp; convert the winner into an approved Purchase Order in 1 click.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowNew(true)}><FiPlus /> New RFQ</button>
        </div>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading RFQs...</div>
      ) : rfqs.length === 0 ? (
        <div className="pro-card pro-empty">No procurement RFQs yet. Create one to compare vendor prices.</div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {rfqs.map((rfq) => {
            const minTotal = (rfq.quotes || []).length ? Math.min(...rfq.quotes.map((q) => Number(q.totalAmount || Infinity))) : null;
            return (
              <div key={rfq._id} className="pro-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>{rfq.title}</strong>
                      <span className="pro-badge slate">{rfq.rfqNumber}</span>
                      <span className={`pro-badge ${rfq.status === 'awarded' ? 'green' : 'amber'}`}>{rfq.status}</span>
                    </div>
                    <div style={{ fontSize: 12.5, opacity: 0.72, marginTop: 4 }}>
                      Item: {rfq.itemName} · Qty: {rfq.quantity} {rfq.neededBy ? `· Needed by ${formatDate(rfq.neededBy)}` : ''}
                      {rfq.awardedVendorName ? ` · Winner: ${rfq.awardedVendorName}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    {rfq.status === 'open' && (
                      <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => setQuoteTarget(rfq)}><FiPlus /> Add Vendor Quote</button>
                    )}
                    <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete ${rfq.rfqNumber}?`)) return; try { await api.delete(`/finance/rfq/${rfq._id}`); toast.success(`Deleted ${rfq.rfqNumber}`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                  </div>
                </div>
                {(rfq.quotes || []).length === 0 ? (
                  <div style={{ fontSize: 13, opacity: 0.7 }}>No vendor quotes entered yet.</div>
                ) : (
                  <div className="pro-table-wrap">
                    <table className="pro-table">
                      <thead><tr><th>Vendor</th><th>Unit Price</th><th>GST %</th><th>Total (incl. GST)</th><th>Delivery</th><th>Terms</th><th /></tr></thead>
                      <tbody>
                        {rfq.quotes.map((q) => {
                          const isBest = minTotal !== null && Number(q.totalAmount) === minTotal;
                          const isWinner = String(rfq.awardedQuoteId || '') === String(q._id);
                          return (
                            <tr key={q._id}>
                              <td><strong>{q.vendorName}</strong> {isBest && <span className="pro-badge green">Lowest</span>}</td>
                              <td>{inr(q.unitPrice)}</td>
                              <td>{q.taxRate}%</td>
                              <td><strong>{inr(q.totalAmount)}</strong></td>
                              <td>{q.deliveryDays} days</td>
                              <td>{q.terms || '—'}</td>
                              <td>
                                {isWinner ? (
                                  <span className="pro-badge green"><FiCheckCircle /> PO Created</span>
                                ) : rfq.status === 'open' ? (
                                  <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => award(rfq, q)}>Award &amp; Create PO</button>
                                ) : null}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showNew && (
        <div className="pro-modal-backdrop" onClick={() => setShowNew(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={createRfq}>
            <div className="pro-modal-head"><h3>Create RFQ</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowNew(false)}><FiX /></button></div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label className="pro-field">RFQ Title *<input className="pro-input" required value={rfqForm.title} onChange={(e) => setRfqForm({ ...rfqForm, title: e.target.value })} placeholder="e.g. Office Laptops Q1" /></label>
              <label className="pro-field">Item / SKU *<input className="pro-input" required value={rfqForm.itemName} onChange={(e) => setRfqForm({ ...rfqForm, itemName: e.target.value })} /></label>
              <div className="pro-form-grid">
                <label className="pro-field">Quantity *<input className="pro-input" type="number" min="1" required value={rfqForm.quantity} onChange={(e) => setRfqForm({ ...rfqForm, quantity: e.target.value })} /></label>
                <label className="pro-field">Needed By<input className="pro-input" type="date" value={rfqForm.neededBy} onChange={(e) => setRfqForm({ ...rfqForm, neededBy: e.target.value })} /></label>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowNew(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Create RFQ</button>
            </div>
          </form>
        </div>
      )}

      {quoteTarget && (
        <div className="pro-modal-backdrop" onClick={() => setQuoteTarget(null)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={addQuote}>
            <div className="pro-modal-head"><h3>Add Quote for {quoteTarget.rfqNumber}</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setQuoteTarget(null)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Vendor Name *<input className="pro-input" required value={qForm.vendorName} onChange={(e) => setQForm({ ...qForm, vendorName: e.target.value })} /></label>
              <label className="pro-field">Vendor Email<input className="pro-input" type="email" value={qForm.vendorEmail} onChange={(e) => setQForm({ ...qForm, vendorEmail: e.target.value })} /></label>
              <label className="pro-field">Unit Price (₹) *<input className="pro-input" type="number" min="1" required value={qForm.unitPrice} onChange={(e) => setQForm({ ...qForm, unitPrice: e.target.value })} /></label>
              <label className="pro-field">GST %<input className="pro-input" type="number" min="0" value={qForm.taxRate} onChange={(e) => setQForm({ ...qForm, taxRate: e.target.value })} /></label>
              <label className="pro-field">Delivery Days<input className="pro-input" type="number" min="0" value={qForm.deliveryDays} onChange={(e) => setQForm({ ...qForm, deliveryDays: e.target.value })} /></label>
              <label className="pro-field">Terms<input className="pro-input" value={qForm.terms} onChange={(e) => setQForm({ ...qForm, terms: e.target.value })} placeholder="Net 30 / Advance" /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setQuoteTarget(null)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Quote</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
