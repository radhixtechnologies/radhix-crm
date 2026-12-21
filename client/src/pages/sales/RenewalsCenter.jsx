import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiRefreshCw, FiFilePlus, FiMail, FiCheckCircle, FiAlertTriangle, FiClock, FiBox, FiMessageSquare } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import Loader from '../../components/common/Loader';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const BUCKET_TONE = {
  overdue: { bg: '#fee2e2', color: '#b91c1c', label: 'Overdue' },
  due7: { bg: '#ffedd5', color: '#c2410c', label: 'Due ≤7d' },
  due15: { bg: '#fef3c7', color: '#b45309', label: 'Due ≤15d' },
  due30: { bg: '#dbeafe', color: '#1d4ed8', label: 'Due ≤30d' },
  upcoming: { bg: '#dcfce7', color: '#15803d', label: 'Upcoming' },
  no_date: { bg: '#f1f5f9', color: '#475569', label: 'No Date' },
};

const RenewalsCenter = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ totalAssets: 0, overdueCount: 0, due7Count: 0, due15Count: 0, due30Count: 0, renewalPipelineValue: 0, overdueValue: 0 });
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [filters, setFilters] = useState({ search: '', category: '', bucket: '' });

  const loadRenewals = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getRenewals(filters);
      if (res.data?.success) {
        setItems(res.data.data || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load renewals.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(loadRenewals, filters.search ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadRenewals, filters.search]);

  const handleInvoice = async (row) => {
    const key = `inv-${row.assetId}`;
    try {
      setBusyKey(key);
      const res = await enterpriseService.createRenewalInvoice(row.clientId, row.assetId, { amount: row.value });
      toast.success(res.data?.message || 'Renewal invoice generated!');
      if (res.data?.data?._id) navigate(`/finance/invoices/${res.data.data._id}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate invoice.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRemind = async (row) => {
    const key = `rem-${row.assetId}`;
    try {
      setBusyKey(key);
      const res = await enterpriseService.sendRenewalReminder(row.clientId, row.assetId);
      if (res.data?.emailSent) toast.success(res.data.message);
      else toast.warning(res.data?.message || 'Reminder logged.');
      if (res.data?.whatsappUrl && !res.data?.emailSent) {
        window.open(res.data.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
      await loadRenewals();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to send reminder.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRenew = async (row) => {
    const key = `ren-${row.assetId}`;
    try {
      setBusyKey(key);
      const res = await enterpriseService.markAssetRenewed(row.clientId, row.assetId, { months: 12 });
      toast.success(res.data?.message || 'Asset renewed for 12 months!');
      await loadRenewals();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to mark renewed.');
    } finally {
      setBusyKey('');
    }
  };

  const buildWaUrl = (row) => {
    const digits = String(row.clientPhone || '').replace(/\D/g, '');
    if (digits.length < 10) return '';
    const phone = digits.length === 10 ? `91${digits}` : digits;
    const text = `Hello ${row.clientName}, reminder: your ${row.category} "${row.name}" is due for renewal on ${row.renewalDate ? formatDate(row.renewalDate) : 'soon'}. Amount: ${formatCurrency(row.value || 0)}.`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">AMC &amp; Asset Renewals</h1>
          <p className="page-subtitle">Automated renewal tracking, reminders &amp; 1-click GST invoicing for domains, hosting, apps &amp; AMCs</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-outline" onClick={loadRenewals}><FiRefreshCw /> Refresh</button>
          <button className="btn btn-primary" onClick={() => navigate('/sales/clients')}><FiBox /> Manage Client Assets</button>
        </div>
      </div>

      <div className="workspace-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FiAlertTriangle size={20} /></div>
          <div><div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{summary.overdueCount}</div><div style={{ fontSize: '12.5px', color: '#6b7280' }}>Overdue • {formatCurrency(summary.overdueValue || 0)}</div></div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FiClock size={20} /></div>
          <div><div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{summary.due7Count}</div><div style={{ fontSize: '12.5px', color: '#6b7280' }}>Due in 7 Days</div></div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg,#3b82f6,#1d4ed8)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FiBox size={20} /></div>
          <div><div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{summary.due30Count + summary.due15Count + summary.due7Count}</div><div style={{ fontSize: '12.5px', color: '#6b7280' }}>Due in 30 Days</div></div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: 'linear-gradient(135deg,#10b981,#059669)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><FiCheckCircle size={20} /></div>
          <div><div style={{ fontSize: '22px', fontWeight: 800, color: '#111827' }}>{formatCurrency(summary.renewalPipelineValue || 0)}</div><div style={{ fontSize: '12.5px', color: '#6b7280' }}>Renewal Pipeline</div></div>
        </div>
      </div>

      <SalesFilterBar
        searchValue={filters.search}
        onSearchChange={(val) => setFilters((p) => ({ ...p, search: val }))}
        searchPlaceholder="Search client, asset name, domain, identifier..."
        quickFilters={[
          { id: 'all', label: 'All Assets', count: summary.totalAssets, active: !filters.bucket, onClick: () => setFilters((p) => ({ ...p, bucket: '' })) },
          { id: 'overdue', label: 'Overdue', tone: 'danger', count: summary.overdueCount, active: filters.bucket === 'overdue', onClick: () => setFilters((p) => ({ ...p, bucket: p.bucket === 'overdue' ? '' : 'overdue' })) },
          { id: 'due7', label: 'Due ≤7d', tone: 'warning', count: summary.due7Count, active: filters.bucket === 'due7', onClick: () => setFilters((p) => ({ ...p, bucket: p.bucket === 'due7' ? '' : 'due7' })) },
          { id: 'due30', label: 'Due ≤30d', tone: 'primary', count: summary.due30Count, active: filters.bucket === 'due30', onClick: () => setFilters((p) => ({ ...p, bucket: p.bucket === 'due30' ? '' : 'due30' })) },
          { id: 'upcoming', label: 'Upcoming', tone: 'success', active: filters.bucket === 'upcoming', onClick: () => setFilters((p) => ({ ...p, bucket: p.bucket === 'upcoming' ? '' : 'upcoming' })) },
        ]}
        filters={[
          {
            key: 'category',
            label: 'Category',
            value: filters.category,
            onChange: (val) => setFilters((p) => ({ ...p, category: val })),
            options: [
              { value: '', label: 'All Categories' },
              { value: 'domain', label: 'Domain' },
              { value: 'hosting', label: 'Hosting' },
              { value: 'website', label: 'Website' },
              { value: 'app', label: 'App' },
              { value: 'software', label: 'Software / AMC' },
              { value: 'license', label: 'License' },
            ],
          },
        ]}
        activeChips={[
          ...(filters.search ? [{ key: 'search', label: 'Search', value: filters.search, onRemove: () => setFilters((p) => ({ ...p, search: '' })) }] : []),
          ...(filters.bucket ? [{ key: 'bucket', label: 'Due', value: filters.bucket, onRemove: () => setFilters((p) => ({ ...p, bucket: '' })) }] : []),
          ...(filters.category ? [{ key: 'category', label: 'Category', value: filters.category, onRemove: () => setFilters((p) => ({ ...p, category: '' })) }] : []),
        ]}
        onClearAll={() => setFilters({ search: '', category: '', bucket: '' })}
        totalCount={items.length}
        resultLabel="assets"
      />

      {loading ? <Loader /> : (
        <div className="table-container-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Asset &amp; Reference</th>
                <th>Category</th>
                <th>Renewal Date</th>
                <th>Due Status</th>
                <th>Value</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length ? items.map((row) => {
                const tone = BUCKET_TONE[row.bucket] || BUCKET_TONE.no_date;
                const waUrl = buildWaUrl(row);
                return (
                  <tr key={`${row.clientId}-${row.assetId}`}>
                    <td>
                      <button type="button" onClick={() => navigate(`/sales/clients/${row.clientId}`)} style={{ border: 'none', background: 'none', padding: 0, fontWeight: 700, color: 'var(--text-main)', cursor: 'pointer', textAlign: 'left' }}>
                        {row.clientCompany || row.clientName}
                      </button>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{row.clientName}</div>
                    </td>
                    <td>
                      <strong style={{ display: 'block' }}>{row.name}</strong>
                      {row.identifier && <span style={{ fontSize: '11.5px', fontFamily: 'monospace', color: 'var(--text-muted)' }}>{row.identifier}</span>}
                    </td>
                    <td style={{ textTransform: 'uppercase', fontSize: '11.5px', fontWeight: 700, color: '#4f46e5' }}>{row.category}</td>
                    <td>
                      {row.renewalDate ? formatDate(row.renewalDate) : '—'}
                      {row.daysRemaining !== null && (
                        <div style={{ fontSize: '11.5px', color: row.daysRemaining < 0 ? '#dc2626' : 'var(--text-muted)' }}>
                          {row.daysRemaining < 0 ? `${Math.abs(row.daysRemaining)}d overdue` : `${row.daysRemaining}d left`}
                        </div>
                      )}
                    </td>
                    <td>
                      <span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, background: tone.bg, color: tone.color }}>
                        {tone.label}
                      </span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(row.value || 0)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm btn-primary" disabled={busyKey === `inv-${row.assetId}`} onClick={() => handleInvoice(row)} title="1-Click Renewal GST Invoice">
                          <FiFilePlus /> Invoice
                        </button>
                        <button type="button" className="btn btn-sm btn-secondary" disabled={busyKey === `rem-${row.assetId}`} onClick={() => handleRemind(row)} title="Send Email Reminder">
                          <FiMail />
                        </button>
                        {waUrl && (
                          <a href={waUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm" style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', textDecoration: 'none' }} title="WhatsApp Reminder">
                            <FiMessageSquare />
                          </a>
                        )}
                        <button type="button" className="btn btn-sm" style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }} disabled={busyKey === `ren-${row.assetId}`} onClick={() => handleRenew(row)} title="Mark Renewed (+12 Months)">
                          <FiCheckCircle /> +1 Yr
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No assets found. Add client assets inside Client 360 → Assets &amp; Deliverables tab.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RenewalsCenter;
