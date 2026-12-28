import { useCallback, useEffect, useState } from 'react';
import { FiRefreshCw, FiUpload, FiCheckCircle, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const SAMPLE_CSV = `Date,Description,Reference,Credit,Debit\n2026-12-20,UPI Payment INV-0001,UTR983241,15000,\n2026-12-21,Office Electricity Bill,NEFT77412,,4500`;

export default function BankReconciliationPage() {
  const [data, setData] = useState({ summary: {}, transactions: [], invoices: [], expenses: [] });
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/bank-reconciliation');
      setData(res.data?.data || { summary: {}, transactions: [], invoices: [], expenses: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load bank reconciliation.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleImport = async (e) => {
    e.preventDefault();
    if (!csvText.trim()) {
      toast.error('Paste bank statement CSV lines or upload a CSV file first.');
      return;
    }
    setImporting(true);
    try {
      const res = await api.post('/finance/bank-reconciliation/import', { csvText });
      toast.success(res.data?.message || 'Statement imported!');
      setCsvText('');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleMatch = async (id, payload) => {
    try {
      const res = await api.patch(`/finance/bank-reconciliation/${id}/match`, payload);
      toast.success(res.data?.message || 'Updated!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Match update failed.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this bank statement entry?')) return;
    try {
      await api.delete(`/finance/bank-reconciliation/${id}`);
      toast.success('Entry deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const s = data.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Bank Reconciliation (CSV Auto-Matcher)</h1>
          <p className="pro-hero-sub">Upload bank statements to auto-match UPI/NEFT/IMPS credits &amp; debits against Invoices &amp; Expenses.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><span className="pro-kpi-label">Total Credits</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{inr(s.credits)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Total Debits</span><strong className="pro-kpi-val" style={{ color: '#dc2626' }}>{inr(s.debits)}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Auto/Manual Matched</span><strong className="pro-kpi-val">{s.matched || 0}</strong></div>
        <div className="pro-kpi"><span className="pro-kpi-label">Needs Review</span><strong className="pro-kpi-val" style={{ color: '#d97706' }}>{s.unmatched || 0}</strong></div>
      </div>

      <form className="pro-card" onSubmit={handleImport} style={{ marginBottom: 16, display: 'grid', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <strong style={{ fontSize: 15 }}>Import Bank Statement CSV</strong>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setCsvText(SAMPLE_CSV)}>Load Sample CSV</button>
            <label className="pro-btn pro-btn-ghost pro-btn-sm" style={{ cursor: 'pointer' }}>
              <FiUpload /> Choose CSV File
              <input type="file" accept=".csv,text/csv" hidden onChange={handleFile} />
            </label>
          </div>
        </div>
        <textarea className="pro-textarea" rows={4} value={csvText} onChange={(e) => setCsvText(e.target.value)} placeholder="Date,Description,Reference,Credit,Debit" />
        <div>
          <button type="submit" className="pro-btn pro-btn-primary" disabled={importing}><FiCheckCircle /> {importing ? 'Matching...' : 'Import & Auto-Match'}</button>
        </div>
      </form>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading bank transactions...</div>
        ) : data.transactions.length === 0 ? (
          <div className="pro-empty">No bank entries imported yet.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Date</th><th>Description / Ref</th><th>Type</th><th>Amount</th><th>Status</th><th>Match</th><th /></tr></thead>
              <tbody>
                {data.transactions.map((tx) => (
                  <tr key={tx._id}>
                    <td>{formatDate(tx.txnDate)}</td>
                    <td><strong>{tx.description}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{tx.reference || tx.matchNote || '—'}</div></td>
                    <td><span className={`pro-badge ${tx.direction === 'credit' ? 'green' : 'red'}`}>{tx.direction}</span></td>
                    <td><strong>{inr(tx.amount)}</strong></td>
                    <td><span className={`pro-badge ${tx.status === 'matched' ? 'green' : tx.status === 'ignored' ? 'slate' : 'amber'}`}>{tx.status}</span></td>
                    <td>
                      {tx.status === 'matched' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12 }}>
                            {tx.matchedInvoice ? `INV ${tx.matchedInvoice.invoiceNumber}` : tx.matchedExpense ? tx.matchedExpense.title : tx.matchNote}
                          </span>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => handleMatch(tx._id, { action: 'unmatch' })}>Undo</button>
                        </div>
                      ) : (
                        <select
                          className="pro-select"
                          style={{ minWidth: 165 }}
                          defaultValue=""
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            if (val === 'ignore') handleMatch(tx._id, { action: 'ignore' });
                            else if (val.startsWith('inv:')) handleMatch(tx._id, { invoiceId: val.slice(4) });
                            else if (val.startsWith('exp:')) handleMatch(tx._id, { expenseId: val.slice(4) });
                            e.target.value = '';
                          }}
                        >
                          <option value="">Link record...</option>
                          {data.invoices.map((inv) => <option key={inv._id} value={`inv:${inv._id}`}>INV {inv.invoiceNumber} ({inr(inv.balanceDue || inv.total)})</option>)}
                          {data.expenses.map((exp) => <option key={exp._id} value={`exp:${exp._id}`}>EXP {exp.title} ({inr(exp.total)})</option>)}
                          <option value="ignore">Mark Ignored</option>
                        </select>
                      )}
                    </td>
                    <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => handleDelete(tx._id)}><FiTrash2 /></button></td>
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
