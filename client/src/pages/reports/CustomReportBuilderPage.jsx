import { useCallback, useEffect, useState } from 'react';
import { FiBarChart2, FiDownload, FiPlay, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const MODULE_COLUMNS = {
  leads: ['name', 'phone', 'email', 'source', 'status', 'createdAt'],
  deals: ['title', 'name', 'stage', 'value', 'status', 'createdAt'],
  invoices: ['invoiceNumber', 'status', 'subtotal', 'tax', 'total', 'dueDate'],
  expenses: ['title', 'category', 'vendor', 'total', 'status', 'date'],
  employees: ['employeeId', 'department', 'designation', 'status', 'joiningDate'],
};

const csvEscape = (val) => {
  const s = val == null ? '' : String(val);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function CustomReportBuilderPage() {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [form, setForm] = useState({
    name: '',
    module: 'leads',
    columns: MODULE_COLUMNS.leads,
    schedule: 'none',
    recipientEmails: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/saved-reports');
      setReports(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load saved reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const switchModule = (mod) => {
    setForm((prev) => ({ ...prev, module: mod, columns: [...(MODULE_COLUMNS[mod] || [])] }));
  };

  const toggleColumn = (col) => {
    setForm((prev) => ({
      ...prev,
      columns: prev.columns.includes(col) ? prev.columns.filter((c) => c !== col) : [...prev.columns, col],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || form.columns.length === 0) {
      toast.error('Provide a report name and select at least one column.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/saved-reports', {
        name: form.name.trim(),
        module: form.module,
        columns: form.columns,
        schedule: form.schedule,
        recipientEmails: form.recipientEmails.split(',').map((s) => s.trim()).filter(Boolean),
      });
      toast.success(res.data?.message || 'Report saved!');
      setForm({ name: '', module: 'leads', columns: [...MODULE_COLUMNS.leads], schedule: 'none', recipientEmails: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save report.');
    } finally {
      setSaving(false);
    }
  };

  const handleRun = async (id) => {
    setRunning(true);
    try {
      const res = await api.get(`/saved-reports/${id}/run`);
      setResult(res.data?.data || null);
      toast.success(`Report generated (${res.data?.data?.rows?.length || 0} rows).`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to run report.');
    } finally {
      setRunning(false);
    }
  };

  const handleDelete = async (rep) => {
    if (!window.confirm(`Delete saved report "${rep.name}"?`)) return;
    try {
      const res = await api.delete(`/saved-reports/${rep._id}`);
      toast.success(res.data?.message || 'Report deleted.');
      if (result?.report?._id === rep._id) setResult(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete report.');
    }
  };

  const exportCsv = () => {
    if (!result?.report || !result?.rows) return;
    const cols = result.report.columns || [];
    const lines = [cols.map(csvEscape).join(',')];
    for (const row of result.rows) {
      lines.push(cols.map((c) => csvEscape(row[c])).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${result.report.name.replace(/[^a-z0-9-_]+/gi, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exported!');
  };

  const formatCell = (col, val) => {
    if (val == null || val === '') return '—';
    if (/date|at$/i.test(col)) return formatDate(val);
    if (/total|subtotal|tax|value/i.test(col) && !Number.isNaN(Number(val))) return `₹${Number(val).toLocaleString('en-IN')}`;
    return String(val);
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Custom Report Builder &amp; Digest</h1>
          <p className="pro-hero-sub">Build reusable Leads, Deals, Invoices, Expenses &amp; Employee reports with 1-click CSV export.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18, marginBottom: 18 }}>
        <form className="pro-card" onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}><FiPlus /> Create Saved Report</h2>
          <label>Report Name *<input className="pro-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Monthly Sales Lead Dump" /></label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label>Module
              <select className="pro-input" value={form.module} onChange={(e) => switchModule(e.target.value)}>
                {Object.keys(MODULE_COLUMNS).map((m) => <option key={m} value={m}>{m.toUpperCase()}</option>)}
              </select>
            </label>
            <label>Digest Cadence
              <select className="pro-input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })}>
                <option value="none">Manual only</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Columns</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(MODULE_COLUMNS[form.module] || []).map((col) => (
                <label key={col} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 999, border: '1px solid rgba(148,163,184,0.35)', fontSize: 12, cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.columns.includes(col)} onChange={() => toggleColumn(col)} />
                  {col}
                </label>
              ))}
            </div>
          </div>
          <label>Digest Recipients (comma-separated)
            <input className="pro-input" value={form.recipientEmails} onChange={(e) => setForm({ ...form, recipientEmails: e.target.value })} placeholder="founder@company.com, ops@company.com" />
          </label>
          <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Report'}</button>
        </form>

        <div className="pro-card">
          <h2 style={{ margin: '0 0 12px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}><FiBarChart2 /> Saved Reports</h2>
          {loading ? (
            <div className="pro-empty">Loading reports...</div>
          ) : reports.length === 0 ? (
            <div className="pro-empty">No saved reports yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {reports.map((rep) => (
                <div key={rep._id} className="pro-kpi-card" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <strong>{rep.name}</strong>
                    <div style={{ fontSize: 12, opacity: 0.72 }}>
                      {rep.module.toUpperCase()} · {(rep.columns || []).length} cols · Digest: {rep.schedule}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="button" className="pro-btn pro-btn-primary" disabled={running} onClick={() => handleRun(rep._id)}>
                      <FiPlay /> Run
                    </button>
                    <button type="button" className="pro-btn pro-btn-ghost" aria-label={`Delete ${rep.name}`} onClick={() => handleDelete(rep)}>
                      <FiTrash2 />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {result && (
        <div className="pro-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>{result.report.name}</h2>
              <span style={{ fontSize: 12, opacity: 0.72 }}>Showing {result.rows.length} rows (max 200 per preview)</span>
            </div>
            <button type="button" className="pro-btn pro-btn-primary" onClick={exportCsv}><FiDownload /> Export CSV</button>
          </div>
          {result.rows.length === 0 ? (
            <div className="pro-empty">No matching records found for this report.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    {(result.report.columns || []).map((c) => <th key={c}>{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, idx) => (
                    <tr key={row._id || idx}>
                      {(result.report.columns || []).map((c) => <td key={c}>{formatCell(c, row[c])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
