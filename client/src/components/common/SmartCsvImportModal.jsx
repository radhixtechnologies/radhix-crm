import { useState } from 'react';
import { FiUpload, FiDownload, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import Modal from './Modal';
import { toast } from '../../utils/toast';

const parseCsvLine = (line) => {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i += 1; }
      else inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

/**
 * Reusable CSV Import Wizard with preview table + downloadable error CSV for invalid rows.
 */
export default function SmartCsvImportModal({ isOpen, onClose, title = 'Import CSV', requiredFields = ['name'], onImportRow }) {
  const [rows, setRows] = useState([]);
  const [headers, setHeaders] = useState([]);
  const [results, setResults] = useState(null);
  const [running, setRunning] = useState(false);

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').replace(/\r/g, '');
      const lines = text.split('\n').filter((l) => l.trim());
      if (lines.length < 2) {
        toast.warning('CSV needs a header row and at least one data row.');
        return;
      }
      const hdrs = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      const parsed = lines.slice(1).map((line, idx) => {
        const vals = parseCsvLine(line);
        const obj = { __row: idx + 2 };
        hdrs.forEach((h, i) => { obj[h] = vals[i] || ''; });
        return obj;
      });
      setHeaders(hdrs);
      setRows(parsed);
      setResults(null);
    };
    reader.readAsText(file);
  };

  const runImport = async () => {
    if (!rows.length || !onImportRow) return;
    setRunning(true);
    const errors = [];
    let okCount = 0;
    for (const row of rows) {
      const missing = requiredFields.filter((f) => !String(row[f] || '').trim());
      if (missing.length) {
        errors.push({ row: row.__row, error: `Missing: ${missing.join(', ')}`, data: row });
        continue;
      }
      try {
        await onImportRow(row);
        okCount += 1;
      } catch (err) {
        errors.push({ row: row.__row, error: err?.response?.data?.message || err.message || 'Import failed', data: row });
      }
    }
    setResults({ okCount, errors });
    setRunning(false);
    if (okCount > 0) toast.success(`Imported ${okCount} row(s).`);
    if (errors.length > 0) toast.warning(`${errors.length} row(s) had errors — download error report.`);
  };

  const downloadErrors = () => {
    if (!results?.errors?.length) return;
    const cols = [...headers, 'error'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const body = results.errors.map((e) => [...headers.map((h) => e.data[h] || ''), e.error].map(esc).join(','));
    const blob = new Blob([[cols.join(','), ...body].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'import-error-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal isOpen={isOpen} onClose={() => !running && onClose()} title={title} size="lg">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, border: '2px dashed var(--border, #cbd5e1)', cursor: 'pointer' }}>
          <FiUpload />
          <span>{rows.length ? `${rows.length} rows ready (${headers.join(', ')})` : 'Select a CSV file to preview & import'}</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} style={{ display: 'none' }} />
        </label>

        {rows.length > 0 && !results && (
          <div style={{ maxHeight: 220, overflow: 'auto', border: '1px solid var(--border, #e2e8f0)', borderRadius: 10 }}>
            <table className="pro-table">
              <thead><tr>{headers.slice(0, 6).map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>
                {rows.slice(0, 5).map((r) => (
                  <tr key={r.__row}>{headers.slice(0, 6).map((h) => <td key={h}>{r[h]}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {results && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 12, borderRadius: 10, background: 'var(--surface, #f8fafc)' }}>
            <div style={{ color: '#059669', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
              <FiCheckCircle /> {results.okCount} row(s) imported successfully
            </div>
            {results.errors.length > 0 && (
              <div style={{ color: '#dc2626', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><FiAlertCircle /> {results.errors.length} row(s) failed</span>
                <button type="button" className="btn btn-secondary" onClick={downloadErrors}><FiDownload /> Download Error CSV</button>
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-secondary" disabled={running} onClick={onClose}>Close</button>
          <button type="button" className="btn btn-primary" disabled={running || !rows.length} onClick={runImport}>
            {running ? 'Importing...' : `Import ${rows.length} Row(s)`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
