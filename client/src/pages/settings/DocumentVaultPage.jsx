import { useCallback, useEffect, useState } from 'react';
import { FiShield, FiPlus, FiRefreshCw, FiTrash2, FiExternalLink, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function DocumentVaultPage() {
  const [data, setData] = useState({ summary: {}, documents: [] });
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'license', docNumber: '', issuer: '', expiryDate: '', reminderDaysBefore: 30, fileUrl: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/document-vault');
      setData(res.data?.data || { summary: {}, documents: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Document e-Vault.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/document-vault', { ...form, reminderDaysBefore: Number(form.reminderDaysBefore) || 30 });
      toast.success(res.data?.message || 'Document vaulted!');
      setOpen(false);
      setForm({ title: '', category: 'license', docNumber: '', issuer: '', expiryDate: '', reminderDaysBefore: 30, fileUrl: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save document.');
    }
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiShield /> Document e-Vault &amp; Expiry Alerts</h1>
          <p className="pro-hero-sub">Track GST, MSME, FSSAI, NDAs, Agreements &amp; Insurance certificates before compliance deadlines hit.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> Add Document</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><span className="pro-kpi-label">Total Documents</span><strong className="pro-kpi-val">{s.total || 0}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Expired</span><strong className="pro-kpi-val" style={{ color: '#dc2626' }}>{s.expired || 0}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Expiring Soon</span><strong className="pro-kpi-val" style={{ color: '#d97706' }}>{s.expiringSoon || 0}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Valid</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{s.valid || 0}</strong></div>
      </div>

      <div className="pro-card">
        {loading ? <div className="pro-empty">Loading vault...</div> : data.documents.length === 0 ? (
          <div className="pro-empty">No compliance documents stored yet.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Document</th><th>Category</th><th>Doc #</th><th>Expiry Date</th><th>Days Left</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {data.documents.map((doc) => (
                  <tr key={doc._id}>
                    <td><strong>{doc.title}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>{doc.issuer || doc.notes || '—'}</div></td>
                    <td><span className="pro-badge indigo">{doc.category.toUpperCase()}</span></td>
                    <td>{doc.docNumber || '—'}</td>
                    <td>{formatDate(doc.expiryDate)}</td>
                    <td>{doc.daysLeft < 0 ? `${Math.abs(doc.daysLeft)}d ago` : `${doc.daysLeft}d`}</td>
                    <td><span className={`pro-badge ${doc.state === 'expired' ? 'red' : doc.state === 'expiring_soon' ? 'amber' : 'green'}`}>{doc.state.replace('_', ' ')}</span></td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        {doc.fileUrl && <a href={doc.fileUrl} target="_blank" rel="noreferrer" className="pro-btn pro-btn-ghost pro-btn-sm"><FiExternalLink /></a>}
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Remove "${doc.title}"?`)) return; try { await api.delete(`/document-vault/${doc._id}`); toast.success(`Removed "${doc.title}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Remove failed.'); } }}><FiTrash2 /></button>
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
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="pro-modal-head"><h3>Add Compliance Document</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Title *<input className="pro-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Company GST Certificate" /></label>
              <label className="pro-field">Category
                <select className="pro-select" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {['gst', 'msme', 'fssai', 'nda', 'agreement', 'license', 'insurance', 'other'].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                </select>
              </label>
              <label className="pro-field">Document Number<input className="pro-input" value={form.docNumber} onChange={(e) => setForm({ ...form, docNumber: e.target.value })} /></label>
              <label className="pro-field">Issuer<input className="pro-input" value={form.issuer} onChange={(e) => setForm({ ...form, issuer: e.target.value })} /></label>
              <label className="pro-field">Expiry Date *<input className="pro-input" type="date" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></label>
              <label className="pro-field">Alert Days Before<input className="pro-input" type="number" min="1" max="180" value={form.reminderDaysBefore} onChange={(e) => setForm({ ...form, reminderDaysBefore: e.target.value })} /></label>
              <label className="pro-field" style={{ gridColumn: '1 / -1' }}>Secure File URL (optional)<input className="pro-input" type="url" placeholder="https://..." value={form.fileUrl} onChange={(e) => setForm({ ...form, fileUrl: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save to Vault</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
