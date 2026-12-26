import { useCallback, useEffect, useState } from 'react';
import { FiDownload, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function LedgerPage() {
  const now = new Date();
  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);

  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ totalCredit: 0, totalDebit: 0, closingBalance: 0, count: 0 });
  const [filters, setFilters] = useState({ startDate: firstDay, endDate: today, type: 'all' });
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/ledger', { params: filters });
      setRows(res.data?.data || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load accounting ledger.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    load();
  }, [load]);

  const exportCsv = () => {
    const header = ['Date', 'Type', 'Reference', 'Party', 'Description', 'Debit', 'Credit', 'Balance'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = rows.map((r) => [
      formatDate(r.date),
      r.type,
      r.reference,
      r.party,
      r.description,
      r.debit,
      r.credit,
      r.balance,
    ].map(esc).join(','));
    const blob = new Blob([[header.join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ledger-${filters.startDate}-to-${filters.endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Ledger CSV exported!');
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Accounting Ledger / Day Book</h1>
          <p className="pro-hero-sub">Chronological Debit/Credit running balance across Invoices, Payments &amp; Expenses.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={exportCsv} disabled={rows.length === 0}>
            <FiDownload /> Export CSV
          </button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={load}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label">Total Credits (Inflow / Billed)</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>{inr(summary.totalCredit)}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Total Debits (Expenses)</div>
          <div className="pro-kpi-val" style={{ color: '#dc2626' }}>{inr(summary.totalDebit)}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Net Closing Balance</div>
          <div className="pro-kpi-val">{inr(summary.closingBalance)}</div>
          <div className="pro-kpi-sub">{summary.count} entries</div>
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }}>
        <div className="pro-field">
          <label>From Date</label>
          <input type="date" className="pro-input" value={filters.startDate} onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value }))} />
        </div>
        <div className="pro-field">
          <label>To Date</label>
          <input type="date" className="pro-input" value={filters.endDate} onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value }))} />
        </div>
        <div className="pro-field">
          <label>Entry Type</label>
          <select className="pro-input" value={filters.type} onChange={(e) => setFilters((p) => ({ ...p, type: e.target.value }))}>
            <option value="all">All Entries</option>
            <option value="invoice">Invoices</option>
            <option value="payment">Payments</option>
            <option value="expense">Expenses</option>
          </select>
        </div>
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading ledger entries...</div>
        ) : rows.length === 0 ? (
          <div className="pro-empty">No ledger transactions found in this period.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Reference</th>
                  <th>Party</th>
                  <th>Description</th>
                  <th style={{ textAlign: 'right' }}>Debit</th>
                  <th style={{ textAlign: 'right' }}>Credit</th>
                  <th style={{ textAlign: 'right' }}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{formatDate(row.date)}</td>
                    <td><span className={`pro-badge ${row.type === 'expense' ? 'red' : row.type === 'payment' ? 'green' : 'indigo'}`} style={{ textTransform: 'capitalize' }}>{row.type}</span></td>
                    <td>{row.reference}</td>
                    <td>{row.party}</td>
                    <td>{row.description}</td>
                    <td style={{ textAlign: 'right', color: row.debit > 0 ? '#dc2626' : '#94a3b8' }}>{row.debit > 0 ? inr(row.debit) : '-'}</td>
                    <td style={{ textAlign: 'right', color: row.credit > 0 ? '#059669' : '#94a3b8' }}>{row.credit > 0 ? inr(row.credit) : '-'}</td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{inr(row.balance)}</td>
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
