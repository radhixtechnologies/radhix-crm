import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiTrash2, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function CreditNotesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ noteType: 'credit', clientName: '', originalInvoiceNumber: '', reason: '', amount: '', gstRate: 18 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/credit-notes');
      setRows(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load credit/debit notes.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/finance/credit-notes', { ...form, amount: Number(form.amount), gstRate: Number(form.gstRate) });
      toast.success(res.data?.message || 'Note created!');
      setOpen(false);
      setForm({ noteType: 'credit', clientName: '', originalInvoiceNumber: '', reason: '', amount: '', gstRate: 18 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create note.');
    }
  };

  const handleDelete = async (row) => {
    if (!window.confirm(`Delete ${row.noteNumber}?`)) return;
    try {
      await api.delete(`/finance/credit-notes/${row._id}`);
      toast.success(`${row.noteNumber} deleted.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Credit &amp; Debit Notes</h1>
          <p className="pro-hero-sub">Issue GST-compliant refunds, invoice adjustments, and price revision notes.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Note</button>
        </div>
      </div>

      <div className="pro-card">
        {loading ? <div className="pro-empty">Loading notes...</div> : rows.length === 0 ? <div className="pro-empty">No credit or debit notes issued yet.</div> : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Note #</th><th>Type</th><th>Client</th><th>Ref Invoice</th><th>Date</th><th>Reason</th><th>Total</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td style={{ fontWeight: 700 }}>{r.noteNumber}</td>
                    <td><span className={`pro-badge ${r.noteType === 'credit' ? 'green' : 'amber'}`} style={{ textTransform: 'uppercase' }}>{r.noteType}</span></td>
                    <td>{r.clientName}</td>
                    <td>{r.originalInvoiceNumber || '-'}</td>
                    <td>{formatDate(r.issueDate)}</td>
                    <td>{r.reason}</td>
                    <td style={{ fontWeight: 700 }}>{inr(r.total)}</td>
                    <td><button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(r)}><FiTrash2 /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Issue Credit / Debit Note" size="md">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <select className="form-select" value={form.noteType} onChange={(e) => setForm({ ...form, noteType: e.target.value })}>
            <option value="credit">Credit Note (Refund / Reduction)</option>
            <option value="debit">Debit Note (Additional Charge)</option>
          </select>
          <input className="form-input" required placeholder="Client Name *" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
          <input className="form-input" placeholder="Original Invoice # (optional)" value={form.originalInvoiceNumber} onChange={(e) => setForm({ ...form, originalInvoiceNumber: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px', gap: 10 }}>
            <input className="form-input" required type="number" min="1" step="0.01" placeholder="Base Amount ₹ *" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input className="form-input" type="number" min="0" placeholder="GST %" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} />
          </div>
          <textarea className="form-input" required rows={2} placeholder="Reason *" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Issue Note</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
