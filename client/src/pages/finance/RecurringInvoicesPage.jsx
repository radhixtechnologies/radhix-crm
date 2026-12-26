import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiPlay, FiPause, FiZap, FiTrash2, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function RecurringInvoicesPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: '',
    clientName: '',
    clientEmail: '',
    frequency: 'monthly',
    amount: '',
    taxRate: 18,
    nextRunDate: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/recurring-invoices');
      setRows(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load recurring invoices.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/finance/recurring-invoices', { ...form, amount: Number(form.amount), taxRate: Number(form.taxRate) });
      toast.success(res.data?.message || 'Recurring invoice profile created!');
      setOpen(false);
      setForm({ ...form, title: '', clientName: '', clientEmail: '', amount: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save profile.');
    }
  };

  const handleGenerate = async (r) => {
    try {
      const res = await api.post(`/finance/recurring-invoices/${r._id}/generate-now`);
      toast.success(res.data?.message || 'Invoice generated!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate invoice.');
    }
  };

  const handleToggle = async (r) => {
    try {
      const res = await api.patch(`/finance/recurring-invoices/${r._id}/toggle`);
      toast.success(res.data?.message || 'Status updated.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to toggle.');
    }
  };

  const handleDelete = async (r) => {
    if (!window.confirm(`Delete "${r.title}"?`)) return;
    try {
      await api.delete(`/finance/recurring-invoices/${r._id}`);
      toast.success('Profile deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Recurring Client Invoices</h1>
          <p className="pro-hero-sub">Auto-generate monthly, quarterly &amp; yearly retainer/AMC GST invoices on schedule (08:30 IST).</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Retainer</button>
        </div>
      </div>

      <div className="pro-card">
        {loading ? <div className="pro-empty">Loading retainers...</div> : rows.length === 0 ? <div className="pro-empty">No recurring invoices configured yet.</div> : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Title</th><th>Client</th><th>Cycle</th><th>Amount</th><th>Next Run</th><th>Generated</th><th>Status</th><th style={{ textAlign: 'right' }}>Actions</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r._id}>
                    <td style={{ fontWeight: 700 }}>{r.title}</td>
                    <td>{r.clientName}</td>
                    <td style={{ textTransform: 'capitalize' }}>{r.frequency}</td>
                    <td>{inr(r.amount)} +{r.taxRate}%</td>
                    <td>{formatDate(r.nextRunDate)}</td>
                    <td>{r.generatedCount || 0}×</td>
                    <td><span className={`pro-badge ${r.status === 'active' ? 'green' : 'slate'}`}>{r.status}</span></td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button type="button" className="pro-btn pro-btn-primary" onClick={() => handleGenerate(r)}><FiZap /> Run Now</button>
                        <button type="button" className="pro-btn pro-btn-ghost" onClick={() => handleToggle(r)}>{r.status === 'active' ? <FiPause /> : <FiPlay />}</button>
                        <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(r)}><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Create Recurring Invoice" size="md">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input className="form-input" required placeholder="Retainer Title (e.g., Monthly SEO & Ads) *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="form-input" required placeholder="Client Name *" value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} />
          <input className="form-input" type="email" placeholder="Client Email" value={form.clientEmail} onChange={(e) => setForm({ ...form, clientEmail: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 90px', gap: 8 }}>
            <select className="form-select" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
            <input className="form-input" required type="number" min="1" placeholder="Amount ₹ *" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <input className="form-input" type="number" min="0" placeholder="GST %" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} />
          </div>
          <input className="form-input" required type="date" value={form.nextRunDate} onChange={(e) => setForm({ ...form, nextRunDate: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Retainer</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
