import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FiCheckCircle, FiTruck, FiXCircle, FiSend, FiPackage } from 'react-icons/fi';
import { API_URL } from '../../services/api';
import { formatDate } from '../../utils/format';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function VendorPortalPage() {
  const { kind, token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [doc, setDoc] = useState(null);
  const [company, setCompany] = useState(null);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneMessage, setDoneMessage] = useState('');

  const [quoteForm, setQuoteForm] = useState({
    vendorName: '',
    vendorEmail: '',
    vendorPhone: '',
    unitPrice: '',
    taxRate: 18,
    deliveryDays: 7,
    terms: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const resp = await fetch(`${API_URL}/public/vendor-portal/${encodeURIComponent(kind)}/${encodeURIComponent(token)}`);
      const json = await resp.json();
      if (!resp.ok || !json.success) {
        throw new Error(json.message || 'This vendor link is invalid or expired.');
      }
      setDoc(json.data.doc);
      setCompany(json.data.company);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [kind, token]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePoAction = async (vendorStatus) => {
    setSubmitting(true);
    setError('');
    try {
      const resp = await fetch(`${API_URL}/public/vendor-portal/po/${encodeURIComponent(token)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vendorStatus, note }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) throw new Error(json.message || 'Could not save response');
      setDoneMessage(json.message || `PO marked ${vendorStatus}`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRfqSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const resp = await fetch(`${API_URL}/public/vendor-portal/rfq/${encodeURIComponent(token)}/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(quoteForm),
      });
      const json = await resp.json();
      if (!resp.ok || !json.success) throw new Error(json.message || 'Failed to submit quote');
      setDoneMessage(`Quote submitted! Total incl. GST: ${inr(json.data?.totalAmount || 0)}`);
      setQuoteForm({ vendorName: '', vendorEmail: '', vendorPhone: '', unitPrice: '', taxRate: 18, deliveryDays: 7, terms: '' });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', padding: '32px 16px', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 820, margin: '0 auto', background: '#fff', borderRadius: 18, border: '1px solid #e2e8f0', boxShadow: '0 20px 50px rgba(15,23,42,0.06)', overflow: 'hidden' }}>
        <div style={{ background: 'linear-gradient(135deg, #0f172a, #312e81)', color: '#fff', padding: '22px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ fontSize: 12, opacity: 0.8, fontWeight: 600 }}>VENDOR SELF-SERVICE PORTAL</div>
            <h1 style={{ margin: '4px 0 0', fontSize: 22 }}>{company?.name || 'Radhix Partner Portal'}</h1>
          </div>
          <span style={{ fontSize: 12, padding: '4px 12px', borderRadius: 999, background: 'rgba(255,255,255,0.16)', fontWeight: 700 }}>
            {kind === 'po' ? 'PURCHASE ORDER' : 'REQUEST FOR QUOTE'}
          </span>
        </div>

        <div style={{ padding: 24 }}>
          {loading ? (
            <p style={{ color: '#64748b' }}>Loading secure vendor document...</p>
          ) : error ? (
            <div style={{ padding: 14, borderRadius: 10, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' }}>{error}</div>
          ) : !doc ? null : kind === 'po' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {doneMessage && (
                <div style={{ padding: 12, borderRadius: 10, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontWeight: 600 }}>
                  {doneMessage}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ margin: 0 }}>{doc.poNumber}</h2>
                  <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>
                    Vendor: <strong>{doc.vendorName}</strong> · Order Date: {formatDate(doc.orderDate)}
                    {doc.expectedDate ? ` · Expected: ${formatDate(doc.expectedDate)}` : ''}
                  </p>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Total PO Value</div>
                  <div style={{ fontSize: 24, fontWeight: 800, color: '#0f172a' }}>{inr(doc.total)}</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#4f46e5' }}>Vendor Status: {(doc.vendorStatus || 'pending').toUpperCase()}</div>
                </div>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', textAlign: 'left' }}>
                      <th style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>Item</th>
                      <th style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>Qty</th>
                      <th style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>Rate</th>
                      <th style={{ padding: 10, borderBottom: '1px solid #e2e8f0' }}>GST %</th>
                      <th style={{ padding: 10, borderBottom: '1px solid #e2e8f0', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(doc.items || []).map((it, idx) => (
                      <tr key={idx}>
                        <td style={{ padding: 10, borderBottom: '1px solid #f1f5f9' }}>{it.name}</td>
                        <td style={{ padding: 10, borderBottom: '1px solid #f1f5f9' }}>{it.quantity}</td>
                        <td style={{ padding: 10, borderBottom: '1px solid #f1f5f9' }}>{inr(it.rate)}</td>
                        <td style={{ padding: 10, borderBottom: '1px solid #f1f5f9' }}>{it.taxRate}%</td>
                        <td style={{ padding: 10, borderBottom: '1px solid #f1f5f9', textAlign: 'right' }}>{inr(it.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Dispatch Note / Remark (optional)</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Share tracking number, delivery ETA, or rejection reason..."
                  style={{ width: '100%', padding: 10, borderRadius: 8, border: '1px solid #cbd5e1', fontFamily: 'inherit' }}
                />
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" disabled={submitting} onClick={() => handlePoAction('accepted')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 10, border: 'none', background: '#059669', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  <FiCheckCircle /> Accept PO
                </button>
                <button type="button" disabled={submitting} onClick={() => handlePoAction('dispatched')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 10, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  <FiTruck /> Mark Dispatched
                </button>
                <button type="button" disabled={submitting} onClick={() => handlePoAction('rejected')} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 10, border: '1px solid #fecaca', background: '#fef2f2', color: '#b91c1c', fontWeight: 700, cursor: 'pointer' }}>
                  <FiXCircle /> Decline PO
                </button>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              {doneMessage && (
                <div style={{ padding: 12, borderRadius: 10, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontWeight: 600 }}>
                  {doneMessage}
                </div>
              )}
              <div style={{ padding: 16, borderRadius: 12, background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 18 }}>
                  <FiPackage /> {doc.rfqNumber}: {doc.title}
                </div>
                <p style={{ margin: '6px 0 0', color: '#475569', fontSize: 14 }}>
                  Item: <strong>{doc.itemName}</strong> · Qty: <strong>{doc.quantity}</strong>
                  {doc.neededBy ? ` · Needed by: ${formatDate(doc.neededBy)}` : ''} · Status: <strong>{doc.status}</strong>
                </p>
              </div>

              {doc.status !== 'open' ? (
                <p style={{ color: '#64748b' }}>This RFQ is closed and no longer accepting new quotes.</p>
              ) : (
                <form onSubmit={handleRfqSubmit} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Company / Vendor Name *</label>
                    <input required value={quoteForm.vendorName} onChange={(e) => setQuoteForm((f) => ({ ...f, vendorName: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Email</label>
                    <input type="email" value={quoteForm.vendorEmail} onChange={(e) => setQuoteForm((f) => ({ ...f, vendorEmail: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Phone</label>
                    <input value={quoteForm.vendorPhone} onChange={(e) => setQuoteForm((f) => ({ ...f, vendorPhone: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Unit Price (₹) *</label>
                    <input type="number" min="0.01" step="0.01" required value={quoteForm.unitPrice} onChange={(e) => setQuoteForm((f) => ({ ...f, unitPrice: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>GST Rate (%)</label>
                    <input type="number" min="0" max="50" value={quoteForm.taxRate} onChange={(e) => setQuoteForm((f) => ({ ...f, taxRate: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Delivery Lead Time (Days)</label>
                    <input type="number" min="0" value={quoteForm.deliveryDays} onChange={(e) => setQuoteForm((f) => ({ ...f, deliveryDays: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1' }} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}>Payment / Warranty Terms</label>
                    <textarea rows={2} value={quoteForm.terms} onChange={(e) => setQuoteForm((f) => ({ ...f, terms: e.target.value }))} style={{ width: '100%', padding: 9, borderRadius: 8, border: '1px solid #cbd5e1', fontFamily: 'inherit' }} />
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <button type="submit" disabled={submitting} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '11px 22px', borderRadius: 10, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>
                      <FiSend /> {submitting ? 'Submitting...' : 'Submit Price Quote'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
