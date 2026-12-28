import { useCallback, useEffect, useState } from 'react';
import { FiTruck, FiPlus, FiRefreshCw, FiFileText, FiPrinter, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function DeliveryChallansPage() {
  const [data, setData] = useState({ challans: [], clients: [] });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    clientId: '',
    recipientName: '',
    recipientGstin: '',
    deliveryAddress: '',
    transporterName: '',
    vehicleNumber: '',
    lrNumber: '',
    eWayBillNumber: '',
    itemName: '',
    itemQty: 1,
    itemRate: '',
    itemHsn: '',
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations/delivery-challans');
      setData(res.data?.data || { challans: [], clients: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load delivery challans.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createChallan = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/operations/delivery-challans', {
        ...form,
        items: [{ name: form.itemName, hsnSac: form.itemHsn, quantity: Number(form.itemQty), rate: Number(form.itemRate) || 0 }],
      });
      toast.success(res.data?.message || 'Delivery Challan created!');
      setOpen(false);
      setForm({ clientId: '', recipientName: '', recipientGstin: '', deliveryAddress: '', transporterName: '', vehicleNumber: '', lrNumber: '', eWayBillNumber: '', itemName: '', itemQty: 1, itemRate: '', itemHsn: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create challan.');
    }
  };

  const updateStatus = async (id, status) => {
    try {
      const res = await api.patch(`/operations/delivery-challans/${id}/status`, { status });
      toast.success(res.data?.message || 'Status updated.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Status update failed.');
    }
  };

  const convertInvoice = async (c) => {
    if (!window.confirm(`Convert ${c.challanNumber} into a GST Invoice (18% tax)?`)) return;
    try {
      const res = await api.post(`/operations/delivery-challans/${c._id}/convert-invoice`, { taxRate: 18 });
      toast.success(res.data?.message || 'Invoice created!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to convert to invoice.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiTruck /> Delivery Challans &amp; Dispatch</h1>
          <p className="pro-hero-sub">Track E-Way Bill #, transporter, vehicle &amp; LR dispatch notes with 1-click GST Invoice conversion.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => window.print()}><FiPrinter /> Print</button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Challan</button>
        </div>
      </div>

      <div className="pro-card">
        {loading ? <div className="pro-empty">Loading challans...</div> : data.challans.length === 0 ? (
          <div className="pro-empty">No delivery challans dispatched yet.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Challan #</th><th>Date</th><th>Recipient</th><th>Vehicle / LR</th><th>E-Way Bill</th><th>Value</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {data.challans.map((c) => (
                  <tr key={c._id}>
                    <td><strong>{c.challanNumber}</strong></td>
                    <td>{formatDate(c.challanDate)}</td>
                    <td><strong>{c.recipientName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{c.recipientGstin || '—'}</div></td>
                    <td>{c.vehicleNumber || '—'}<div style={{ fontSize: 11.5, opacity: 0.7 }}>{c.lrNumber ? `LR: ${c.lrNumber}` : c.transporterName || '—'}</div></td>
                    <td>{c.eWayBillNumber || '—'}</td>
                    <td><strong>{inr(c.totalValue)}</strong></td>
                    <td>
                      <select className="pro-select" style={{ minWidth: 120 }} value={c.status} onChange={(e) => updateStatus(c._id, e.target.value)}>
                        {['packed', 'dispatched', 'in_transit', 'delivered', 'cancelled'].map((st) => <option key={st} value={st}>{st.replace('_', ' ')}</option>)}
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {c.convertedInvoice ? (
                          <span className="pro-badge green">{c.convertedInvoice.invoiceNumber || 'Invoiced'}</span>
                        ) : (
                          <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => convertInvoice(c)}><FiFileText /> To Invoice</button>
                        )}
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete ${c.challanNumber}?`)) return; try { await api.delete(`/operations/delivery-challans/${c._id}`); toast.success(`Deleted ${c.challanNumber}`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div className="pro-modal-backdrop" onClick={() => setOpen(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={createChallan}>
            <div className="pro-modal-head"><h3>Create Delivery Challan</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Link Client (for Invoice)
                <select className="pro-select" value={form.clientId} onChange={(e) => {
                  const cl = data.clients.find((x) => x._id === e.target.value);
                  setForm({ ...form, clientId: e.target.value, recipientName: cl?.name || form.recipientName, recipientGstin: cl?.gstin || form.recipientGstin });
                }}>
                  <option value="">Manual recipient...</option>
                  {data.clients.map((cl) => <option key={cl._id} value={cl._id}>{cl.name}</option>)}
                </select>
              </label>
              <label className="pro-field">Recipient Name *<input className="pro-input" required value={form.recipientName} onChange={(e) => setForm({ ...form, recipientName: e.target.value })} /></label>
              <label className="pro-field">GSTIN<input className="pro-input" value={form.recipientGstin} onChange={(e) => setForm({ ...form, recipientGstin: e.target.value })} /></label>
              <label className="pro-field">Transporter<input className="pro-input" value={form.transporterName} onChange={(e) => setForm({ ...form, transporterName: e.target.value })} /></label>
              <label className="pro-field">Vehicle #<input className="pro-input" value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value.toUpperCase() })} placeholder="DL01AB1234" /></label>
              <label className="pro-field">LR / AWB #<input className="pro-input" value={form.lrNumber} onChange={(e) => setForm({ ...form, lrNumber: e.target.value })} /></label>
              <label className="pro-field">E-Way Bill #<input className="pro-input" value={form.eWayBillNumber} onChange={(e) => setForm({ ...form, eWayBillNumber: e.target.value })} /></label>
              <label className="pro-field">Delivery Address<input className="pro-input" value={form.deliveryAddress} onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })} /></label>
              <label className="pro-field">Item Name *<input className="pro-input" required value={form.itemName} onChange={(e) => setForm({ ...form, itemName: e.target.value })} /></label>
              <label className="pro-field">HSN/SAC<input className="pro-input" value={form.itemHsn} onChange={(e) => setForm({ ...form, itemHsn: e.target.value })} /></label>
              <label className="pro-field">Qty *<input className="pro-input" type="number" min="1" required value={form.itemQty} onChange={(e) => setForm({ ...form, itemQty: e.target.value })} /></label>
              <label className="pro-field">Unit Rate (₹)<input className="pro-input" type="number" min="0" value={form.itemRate} onChange={(e) => setForm({ ...form, itemRate: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Create Challan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
