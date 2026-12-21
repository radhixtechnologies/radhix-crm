import { useCallback, useEffect, useState } from 'react';
import { FiDownload, FiFileText, FiRefreshCw } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import Loader from '../../components/common/Loader';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const saveBlob = (blobData, filename, type) => {
  const url = window.URL.createObjectURL(new Blob([blobData], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

const GstComplianceHub = () => {
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);

  const [dateFrom, setDateFrom] = useState(firstOfMonth);
  const [dateTo, setDateTo] = useState(today);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState('');
  const [rows, setRows] = useState([]);
  const [company, setCompany] = useState({});
  const [summary, setSummary] = useState({ totalInvoices: 0, b2bCount: 0, b2cCount: 0, totalTaxable: 0, totalCgst: 0, totalSgst: 0, totalIgst: 0, totalTax: 0, totalValue: 0 });

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getGstSummary({ dateFrom, dateTo });
      if (res.data?.success) {
        setRows(res.data.data || []);
        setSummary(res.data.summary || {});
        setCompany(res.data.company || {});
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load GST summary.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = async (kind) => {
    try {
      setExporting(kind);
      const params = { dateFrom, dateTo };
      if (kind === 'json') {
        const res = await enterpriseService.downloadGstr1Json(params);
        saveBlob(res.data, `GSTR1_${dateFrom}_to_${dateTo}.json`, 'application/json');
        toast.success('GSTR-1 JSON exported!');
      } else if (kind === 'csv') {
        const res = await enterpriseService.downloadGstr1Csv(params);
        saveBlob(res.data, `GSTR1_${dateFrom}_to_${dateTo}.csv`, 'text/csv');
        toast.success('GSTR-1 CSV / Excel exported!');
      } else {
        const res = await enterpriseService.downloadTallyXml(params);
        saveBlob(res.data, `Tally_Sales_Vouchers_${dateFrom}_to_${dateTo}.xml`, 'application/xml');
        toast.success('TallyPrime XML downloaded!');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Export failed.');
    } finally {
      setExporting('');
    }
  };

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">GST Compliance &amp; Tally Export</h1>
          <p className="page-subtitle">
            {company.name ? `${company.name}${company.gstin ? ` • GSTIN: ${company.gstin}` : ''}` : 'Generate GSTR-1 JSON, CSV & TallyPrime XML sales vouchers in 1 click'}
          </p>
        </div>
        <div className="header-actions" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={() => handleExport('csv')} disabled={exporting === 'csv'}>
            <FiDownload /> {exporting === 'csv' ? 'Exporting...' : 'GSTR-1 CSV'}
          </button>
          <button className="btn btn-outline" onClick={() => handleExport('json')} disabled={exporting === 'json'}>
            <FiFileText /> {exporting === 'json' ? 'Exporting...' : 'GSTR-1 JSON'}
          </button>
          <button className="btn btn-primary" onClick={() => handleExport('tally')} disabled={exporting === 'tally'}>
            <FiDownload /> {exporting === 'tally' ? 'Exporting...' : 'Tally XML'}
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', background: 'var(--bg-surface,#fff)', border: '1px solid var(--border-color,#e2e8f0)', borderRadius: '14px', padding: '14px 18px', marginBottom: '18px' }}>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>From Date</label>
          <input type="date" className="form-input" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>To Date</label>
          <input type="date" className="form-input" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </div>
        <button type="button" className="btn btn-secondary" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="workspace-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px', marginBottom: '20px' }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>INVOICES (B2B / B2C)</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{summary.totalInvoices} <small style={{ fontSize: '13px', color: '#64748b' }}>({summary.b2bCount} / {summary.b2cCount})</small></div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>TAXABLE VALUE</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#1d4ed8' }}>{formatCurrency(summary.totalTaxable || 0)}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>OUTPUT GST (CGST+SGST+IGST)</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#d97706' }}>{formatCurrency(summary.totalTax || 0)}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>TOTAL INVOICE VALUE</div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: '#059669' }}>{formatCurrency(summary.totalValue || 0)}</div>
        </div>
      </div>

      {loading ? <Loader /> : (
        <div className="table-container-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Invoice #</th>
                <th>Date</th>
                <th>Buyer</th>
                <th>GSTIN</th>
                <th>Taxable</th>
                <th>CGST</th>
                <th>SGST</th>
                <th>IGST</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((r) => (
                <tr key={r._id}>
                  <td><span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '11px', fontWeight: 700, background: r.category === 'B2B' ? '#dbeafe' : '#f3e8ff', color: r.category === 'B2B' ? '#1d4ed8' : '#7e22ce' }}>{r.category}</span></td>
                  <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{r.invoiceNumber}</td>
                  <td>{formatDate(r.issueDate)}</td>
                  <td>{r.buyerName}</td>
                  <td style={{ fontFamily: 'monospace', fontSize: '12px' }}>{r.buyerGstin || 'URP'}</td>
                  <td>{formatCurrency(r.taxableValue)}</td>
                  <td>{formatCurrency(r.cgst)}</td>
                  <td>{formatCurrency(r.sgst)}</td>
                  <td>{formatCurrency(r.igst)}</td>
                  <td style={{ fontWeight: 700 }}>{formatCurrency(r.invoiceValue)}</td>
                </tr>
              )) : (
                <tr><td colSpan="10" style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>No invoices found in this date range.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default GstComplianceHub;
