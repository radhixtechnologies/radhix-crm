import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { FiDownload, FiPrinter, FiRefreshCw } from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { reportService as api } from '../../services/reportService';
import { csv, previousRange, isoDay, total } from './reportTools.mjs';
import './reports.css';

const reports = {
  sales: ['Sales performance', 'sales', api.getSalesPerformance, 'Owner', { revenue: 'Revenue', dealsWon: 'Deals won' }, 'Won deals by close date'],
  leads: ['Lead conversion', 'sales', api.getLeadConversion, 'Source', { totalCount: 'Leads', convertedCount: 'Converted', conversionRate: 'Conversion %' }, 'Leads created in this period'],
  marketing: ['Marketing ROI', 'marketing', api.getMarketingROI, 'Campaign', { actualSpend: 'Spend', budget: 'Budget', earned: 'Revenue', roi: 'ROI %' }, 'Campaigns created in this period'],
  team: ['Team activity', 'hrm', api.team, 'Department', { hours: 'Hours logged', records: 'Attendance records', assigned: 'Tasks created', completed: 'Of these, completed' }, 'Attendance dates and current status of tasks created in this period'],
  invoices: ['Invoice balances', 'finance', api.invoices, 'Status', { billed: 'Billed', received: 'Received', outstanding: 'Outstanding', invoices: 'Invoices' }, 'By issue date, excluding drafts and cancellations'],
};
const colors = ['#6366f1','#0891b2','#16a34a','#ea580c','#db2777'];
const format = value => value == null ? 'N/A' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const normalize = rows => rows.map(row => ({
  ...row, name: row.name || row._id || 'Unknown', earned: row.metrics?.revenue ?? 0,
  roi: row.actualSpend ? row.roi : null,
}));

function Results({ type, dates, reload }) {
  const [title,,fetchRows, group, columns, note] = reports[type];
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [metric, setMetric] = useState(Object.keys(columns)[0]);
  const [currency, setCurrency] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(Object.keys(columns));
  const [pie, setPie] = useState(type === 'leads');
  const { startDate, endDate } = dates;
  const prior = previousRange(startDate, endDate);

  useEffect(() => {
    let live = true;
    const range = previousRange(startDate, endDate);
    async function load(params) {
      const { data } = await fetchRows(params);
      if (!data.success || !Array.isArray(data.data)) throw new Error('Report unavailable');
      return normalize(data.data);
    }
    Promise.all([load({ startDate, endDate }), range ? load(range) : []])
      .then(([current, previous]) => { if (live) setResult({ current, previous }); })
      .catch(err => { if (live) setError(err.response?.data?.message || 'Unable to load this report.'); });
    return () => { live = false; };
  }, [fetchRows, startDate, endDate]);

  if (error) return <p role="alert">{error} <button onClick={reload}>Retry</button></p>;
  if (!result) return <p role="status">Loading report...</p>;
  const currencies = [...new Set([...result.current, ...result.previous].map(row => row.currency).filter(Boolean))];
  const unit = currency || currencies[0];
  const filter = row => (!unit || row.currency === unit) && row.name.toLowerCase().includes(query.trim().toLowerCase());
  const rows = result.current.filter(filter).sort((a,b) => b[metric] - a[metric]);
  const previous = result.previous.filter(filter);
  const chart = rows.slice(0,10);
  const keys = Object.keys(columns).filter(key => shown.includes(key));
  const headers = [group, ...keys.map(key => columns[key])];
  const period = (startDate || 'First record') + ' to ' + (endDate || 'Latest');
  async function workbook() {
    setExporting(true);
    setExportError('');
    try {
      const response = await api.workbook(type, { startDate, endDate, currency: unit, search: query, columns: keys.join(','), metric });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(response.data);
      link.download = type + '.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch { setExportError('Excel export failed. Retry or use CSV.'); }
    finally { setExporting(false); }
  }
  function download() {
    const lines = [[...headers, 'Currency', 'Period'], ...rows.map(row => [row.name, ...keys.map(key => row[key]), unit || '', period])];
    const url = URL.createObjectURL(new Blob([csv(lines)], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = [type, unit, startDate, endDate].filter(Boolean).join('-') + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <>
    <section>
      <h2>{title} {unit && '(' + unit + ')'}</h2>
      <p>{note} &middot; {period} IST</p>
      <div className="rp-tools">
        <input aria-label={'Search by ' + group} type="search" placeholder={'Search by ' + group.toLowerCase()} value={query} onChange={e => setQuery(e.target.value)} />
        {unit && <select aria-label="Currency" value={unit} onChange={e => setCurrency(e.target.value)}>{currencies.map(c => <option key={c}>{c}</option>)}</select>}
        <button disabled={!rows.length || exporting} onClick={workbook}><FiDownload /> {exporting ? 'Preparing...' : 'Excel'}</button>
        <button disabled={!rows.length} onClick={download}><FiDownload /> CSV</button>
        <button disabled={!rows.length} onClick={() => window.print()}><FiPrinter /> Print / PDF</button>
      </div>
      {exportError && <p role="alert">{exportError}</p>}
      {prior && <p>Compared with {prior.startDate} to {prior.endDate}</p>}
      <div className="rp-kpis">
        {Object.entries(columns).map(([key, label]) => {
          const now = total(rows,key), before = total(previous,key);
          return <button key={key} aria-pressed={key === metric} onClick={() => { setMetric(key); setPie(false); }}>
            {label}<strong>{format(now)}</strong>
            {prior && <small>Previous {format(before)} {now != null && before != null && '(' + (now > before ? '+' : '') + format(now - before) + ')'}</small>}
          </button>;
        })}
      </div>
    </section>
    {!rows.length ? <section role="status">No matching records. Try another period or clear your search.</section> : <>
      <section className="rp-chart">
        <h2>{columns[metric]} by {group.toLowerCase()}</h2>
        {rows.length > 10 && <p>Top 10 of {rows.length} results</p>}
        {type === 'leads' && metric === 'totalCount' && <button onClick={() => setPie(!pie)}>{pie ? 'Bar chart' : 'Pie chart'}</button>}
        <ResponsiveContainer width="100%" height={275}>
          {pie ? <PieChart><Pie data={chart} dataKey={metric} nameKey="name" label outerRadius="72%">
            {chart.map((row,i) => <Cell key={i} fill={colors[i % colors.length]} />)}
          </Pie><Tooltip /></PieChart> :
          <BarChart data={chart} margin={{ left: 10, top: 22 }}>
            <CartesianGrid vertical={false} stroke="var(--ws-rule)" />
            <XAxis dataKey="name" tick={{ fill: 'var(--ws-muted)', fontSize: 11 }} />
            <YAxis width={60} tickFormatter={v => Intl.NumberFormat('en', { notation: 'compact' }).format(v)} />
            <Tooltip formatter={format} contentStyle={{ background: 'var(--ws-panel)', color: 'var(--ws-ink)' }} />
            <Bar dataKey={metric} name={columns[metric]} fill="var(--primary-color)" radius={[6,6,0,0]} maxBarSize={56} isAnimationActive={false} />
          </BarChart>}
        </ResponsiveContainer>
      </section>
      <section>
        <h2>Details ({rows.length})</h2>
        <details><summary>Table and CSV columns</summary>
          {Object.entries(columns).map(([key,label]) => <label key={key}><input type="checkbox" checked={shown.includes(key)}
            disabled={shown.length === 1 && shown.includes(key)}
            onChange={e => setShown(e.target.checked ? [...shown,key] : shown.filter(k => k !== key))} /> {label}</label>)}
        </details>
        <div className="rp-scroll" tabIndex={0}>
          <table><thead><tr>{headers.map(name => <th key={name}>{name}</th>)}</tr></thead>
          <tbody>{rows.map((row,i) => <tr key={i}><td>{row.name}</td>{keys.map(key => <td key={key}>{format(row[key])}</td>)}</tr>)}</tbody></table>
        </div>
      </section>
    </>}
  </>;
}

export default function ReportsDashboard() {
  const { roleSlug, hasModuleAccess } = useAuth();
  const allowed = Object.keys(reports).filter(key => {
    const module = reports[key][1];
    return roleSlug === 'super_admin' || (hasModuleAccess(module) &&
      (!['team','invoices'].includes(key) || ['admin', module + '_admin', module + '_manager'].includes(roleSlug)));
  });
  const [selected, setSelected] = useState('');
  const type = allowed.includes(selected) ? selected : allowed[0];
  const [dates, setDates] = useState({ startDate: '', endDate: '' });
  const [draft, setDraft] = useState(dates);
  const [version, setVersion] = useState(0);
  const reload = () => setVersion(n => n + 1);
  function preset(days) {
    const now = Date.now() + 19800000;
    const range = { startDate: days ? isoDay(now - (days - 1) * 86400000) : '', endDate: days ? isoDay(now) : '' };
    setDraft(range);
    setDates(range);
  }
  if (!type) return <p role="status">No reports available for this role.</p>;
  return <main className="rp">
    <h1 className="page-title">Reports &amp; analytics</h1>
    <div className="rp-tools">
      {allowed.map(key => <button key={key} aria-pressed={type === key} onClick={() => setSelected(key)}>{reports[key][0]}</button>)}
    </div>
    <form className="rp-tools" onSubmit={e => { e.preventDefault(); setDates(draft); }}>
      <label>From<input type="date" max={draft.endDate} value={draft.startDate} onChange={e => setDraft({ ...draft, startDate: e.target.value })}/></label>
      <label>To<input type="date" min={draft.startDate} value={draft.endDate} onChange={e => setDraft({ ...draft, endDate: e.target.value })}/></label>
      <button type="submit">Apply</button>
      {[7,30,90,0].map(n => <button key={n} type="button" onClick={() => preset(n)}>{n ? n + ' days' : 'All time'}</button>)}
      <button type="button" onClick={reload}><FiRefreshCw /> Refresh</button>
    </form>
    <Results key={[type,dates.startDate,dates.endDate,version].join(':')} type={type} dates={dates} reload={reload} />
  </main>;
}
