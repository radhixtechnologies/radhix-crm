import { useCallback, useEffect, useState } from 'react';
import { FiClock, FiFileText, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function BillableBillingPage() {
  const [data, setData] = useState({ timesheets: [], clients: [] });
  const [selectedIds, setSelectedIds] = useState([]);
  const [clientId, setClientId] = useState('');
  const [hourlyRate, setHourlyRate] = useState(1500);
  const [taxRate, setTaxRate] = useState(18);
  const [description, setDescription] = useState('Billable Consulting & Delivery Hours');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/billable-billing');
      setData(res.data?.data || { timesheets: [], clients: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load timesheets.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedHours = data.timesheets.filter((t) => selectedIds.includes(t._id)).reduce((s, t) => s + Number(t.hours || 0), 0);
  const subtotal = Math.round(selectedHours * (Number(hourlyRate) || 0) * 100) / 100;
  const gst = Math.round(((subtotal * (Number(taxRate) || 0)) / 100) * 100) / 100;
  const total = Math.round((subtotal + gst) * 100) / 100;

  const handleConvert = async (e) => {
    e.preventDefault();
    if (!clientId || !selectedIds.length) {
      toast.error('Select a client and at least one timesheet entry.');
      return;
    }
    setCreating(true);
    try {
      const res = await api.post('/finance/billable-billing/convert', {
        clientId,
        timesheetIds: selectedIds,
        hourlyRate: Number(hourlyRate),
        taxRate: Number(taxRate),
        description,
      });
      toast.success(res.data?.message || 'GST Invoice generated!');
      setSelectedIds([]);
      await load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate invoice.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiClock /> Billable Hours → 1-Click GST Invoice</h1>
          <p className="pro-hero-sub">Select employee timesheets, set hourly rate &amp; GST %, and bill clients instantly.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <form className="pro-card" onSubmit={handleConvert} style={{ marginBottom: 16 }}>
        <div className="pro-form-grid">
          <label className="pro-field">Client *
            <select className="pro-select" required value={clientId} onChange={(e) => setClientId(e.target.value)}>
              <option value="">Select client...</option>
              {data.clients.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </label>
          <label className="pro-field">Hourly Rate (₹) *<input className="pro-input" type="number" min="1" required value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} /></label>
          <label className="pro-field">GST %<input className="pro-input" type="number" min="0" max="50" value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></label>
          <label className="pro-field">Line Item Label<input className="pro-input" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 14, padding: 12, borderRadius: 10, background: 'rgba(79,70,229,0.08)' }}>
          <div style={{ fontSize: 13.5 }}>
            Selected: <strong>{selectedIds.length}</strong> entries · <strong>{selectedHours.toFixed(2)} hrs</strong> · Subtotal <strong>{inr(subtotal)}</strong> + GST <strong>{inr(gst)}</strong> = <strong style={{ color: '#4f46e5' }}>{inr(total)}</strong>
          </div>
          <button type="submit" className="pro-btn pro-btn-primary" disabled={creating || !selectedIds.length}>
            <FiFileText /> {creating ? 'Creating Invoice...' : 'Generate GST Invoice'}
          </button>
        </div>
      </form>

      <div className="pro-card">
        {loading ? <div className="pro-empty">Loading workspace timesheets...</div> : data.timesheets.length === 0 ? (
          <div className="pro-empty">No timesheet logs found yet.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th style={{ width: 42 }} /><th>Date</th><th>Employee</th><th>Work Description</th><th>Hours</th></tr></thead>
              <tbody>
                {data.timesheets.map((t) => (
                  <tr key={t._id}>
                    <td><input type="checkbox" checked={selectedIds.includes(t._id)} onChange={() => toggle(t._id)} /></td>
                    <td>{formatDate(t.date)}</td>
                    <td><strong>{t.employee?.user?.name || t.employee?.employeeId || 'Team'}</strong></td>
                    <td>{t.workDescription}</td>
                    <td><strong>{t.hours}h</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
