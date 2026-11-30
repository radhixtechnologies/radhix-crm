import { useCallback, useEffect, useState } from 'react';
import { FiShield, FiRefreshCw } from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import './AuditLogViewer.css';

const AuditLogViewer = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [filters, setFilters] = useState({ search: '', module: '', action: '' });

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await growthService.getAuditLogs({
        page: pagination.page,
        limit: 25,
        ...(filters.search ? { search: filters.search } : {}),
        ...(filters.module ? { module: filters.module } : {}),
        ...(filters.action ? { action: filters.action } : {}),
      });
      if (res.data?.success) {
        setLogs(res.data.data || []);
        setPagination((p) => ({
          ...p,
          total: res.data.total || 0,
          pages: res.data.pages || 1,
        }));
      }
    } catch (err) {
      console.error('Error loading audit logs:', err);
    } finally {
      setLoading(false);
    }
  }, [pagination.page, filters]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const badgeClass = (act) => {
    if (act === 'delete') return 'audit-action-delete';
    if (act === 'create' || act === 'convert') return 'audit-action-create';
    if (act === 'update' || act === 'config_change') return 'audit-action-update';
    return 'audit-action-default';
  };

  return (
    <div className="audit-page">
      <div className="audit-header">
        <div>
          <h1>
            <FiShield color="#2563eb" /> Security & Activity Audit Trail
          </h1>
          <p>
            Track lead deletions, bulk actions, quotation-to-invoice conversions, and sensitive AI Calling / Routing configuration updates.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={loadLogs}
          disabled={loading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <FiRefreshCw /> {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <div className="audit-card">
        <div className="audit-filters">
          <input
            type="text"
            placeholder="Filter by entity or module..."
            value={filters.search}
            onChange={(e) => {
              setPagination((p) => ({ ...p, page: 1 }));
              setFilters((f) => ({ ...f, search: e.target.value }));
            }}
          />

          <select
            value={filters.module}
            onChange={(e) => {
              setPagination((p) => ({ ...p, page: 1 }));
              setFilters((f) => ({ ...f, module: e.target.value }));
            }}
          >
            <option value="">All Modules</option>
            <option value="sales">Sales CRM</option>
            <option value="settings">Settings & Automation</option>
            <option value="finance">Finance</option>
            <option value="employee">Employee</option>
            <option value="hrm">HRM</option>
            <option value="auth">Auth</option>
          </select>

          <select
            value={filters.action}
            onChange={(e) => {
              setPagination((p) => ({ ...p, page: 1 }));
              setFilters((f) => ({ ...f, action: e.target.value }));
            }}
          >
            <option value="">All Actions</option>
            <option value="create">Create</option>
            <option value="update">Update</option>
            <option value="delete">Delete</option>
            <option value="convert">Convert</option>
            <option value="config_change">Config Change</option>
            <option value="export">Export</option>
            <option value="login">Login</option>
          </select>
        </div>

        <div className="audit-table-wrap">
          <table className="audit-table">
            <thead>
              <tr>
                <th>Time (IST)</th>
                <th>User</th>
                <th>Action</th>
                <th>Module</th>
                <th>Entity</th>
                <th>Change Details</th>
                <th>IP Address</th>
              </tr>
            </thead>
            <tbody>
              {loading && logs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                    Loading audit records...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: '28px', color: '#64748b' }}>
                    No audit records found matching your filters.
                  </td>
                </tr>
              ) : (
                logs.map((row) => (
                  <tr key={row._id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#475569' }}>
                      {new Date(row.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{row.user?.name || 'System User'}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>{row.user?.email || ''}</div>
                    </td>
                    <td>
                      <span className={`audit-action-badge ${badgeClass(row.action)}`}>
                        {row.action}
                      </span>
                    </td>
                    <td style={{ textTransform: 'capitalize', fontWeight: 500 }}>{row.module}</td>
                    <td style={{ fontWeight: 600 }}>{row.entity}</td>
                    <td>
                      {row.details ? (
                        <code style={{ fontSize: '11.5px', color: '#334155', wordBreak: 'break-word' }}>
                          {typeof row.details === 'string' ? row.details : JSON.stringify(row.details)}
                        </code>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                    <td style={{ fontSize: '12px', color: '#64748b' }}>{row.ipAddress || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.pages > 1 && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '10px', marginTop: '14px' }}>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              disabled={pagination.page <= 1}
              onClick={() => setPagination((p) => ({ ...p, page: p.page - 1 }))}
            >
              Prev
            </button>
            <span style={{ fontSize: '12.5px', fontWeight: 600 }}>
              Page {pagination.page} of {pagination.pages}
            </span>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              disabled={pagination.page >= pagination.pages}
              onClick={() => setPagination((p) => ({ ...p, page: p.page + 1 }))}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AuditLogViewer;
