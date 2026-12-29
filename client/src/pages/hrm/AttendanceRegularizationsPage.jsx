import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiPlus, FiCheck, FiX, FiRefreshCw, FiSearch } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import { useAuth } from '../../context/AuthContext';
import Modal from '../../components/common/Modal';
import HrmWorkflowStepper from '../../components/hrm/HrmWorkflowStepper';
import PaginationBar from '../../components/common/PaginationBar';
import useClientPagination from '../../hooks/useClientPagination';
import '../../styles/pro-suite.css';

export default function AttendanceRegularizationsPage() {
  const { isAdmin, isSuperAdmin } = useAuth();
  const isMgr = isAdmin || isSuperAdmin;
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    requestedCheckIn: '',
    requestedCheckOut: '',
    reason: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/attendance-regularizations');
      setRows(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load regularisation requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        date: form.date,
        reason: form.reason,
        requestedCheckIn: form.requestedCheckIn ? `${form.date}T${form.requestedCheckIn}:00` : null,
        requestedCheckOut: form.requestedCheckOut ? `${form.date}T${form.requestedCheckOut}:00` : null,
      };
      const res = await api.post('/attendance-regularizations', payload);
      toast.success(res.data?.message || 'Request submitted!');
      setOpen(false);
      setForm({ ...form, requestedCheckIn: '', requestedCheckOut: '', reason: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit request.');
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (id, status) => {
    try {
      const res = await api.patch(`/attendance-regularizations/${id}/review`, { status });
      toast.success(res.data?.message || `Request ${status}.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to review request.');
    }
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter && r.status !== statusFilter) return false;
      if (!q) return true;
      return `${r.employee?.user?.name || ''} ${r.employee?.employeeId || ''} ${r.employee?.department || ''} ${r.reason || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [rows, search, statusFilter]);

  const pager = useClientPagination(filteredRows, 10);

  return (
    <div className="pro-page">
      <HrmWorkflowStepper active="attendance" />
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Attendance Regularisation</h1>
          <p className="pro-hero-sub">Request check-in / missed checkout corrections and approve employee attendance updates.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> Request Fix</button>
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 220px', minWidth: 180 }}>
          <FiSearch style={{ color: '#64748b', flexShrink: 0 }} />
          <input className="pro-input" placeholder="Search employee or reason..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        </div>
        <select className="pro-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ minWidth: 140 }}>
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
        {(search || statusFilter) && (
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => { setSearch(''); setStatusFilter(''); }}>
            <FiX /> Clear
          </button>
        )}
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading requests...</div>
        ) : filteredRows.length === 0 ? (
          <div className="pro-empty">No attendance regularisation requests match your filter.</div>
        ) : (
          <>
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Reason</th>
                  <th>Status</th>
                  {isMgr && <th style={{ textAlign: 'right' }}>Review</th>}
                </tr>
              </thead>
              <tbody>
                {pager.pageItems.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{r.employee?.user?.name || r.employee?.employeeId || 'Employee'}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>{r.employee?.department || ''}</div>
                    </td>
                    <td>{formatDate(r.date)}</td>
                    <td>{r.reason}</td>
                    <td><span className={`pro-badge ${r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'red' : 'amber'}`} style={{ textTransform: 'capitalize' }}>{r.status}</span></td>
                    {isMgr && (
                      <td style={{ textAlign: 'right' }}>
                        {r.status === 'pending' && (
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="pro-btn pro-btn-primary" onClick={() => handleReview(r._id, 'approved')}><FiCheck /> Approve</button>
                            <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleReview(r._id, 'rejected')}><FiX /> Reject</button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={pager.page}
            limit={pager.limit}
            total={pager.total}
            totalPages={pager.totalPages}
            onPageChange={pager.setPage}
            onLimitChange={pager.setLimit}
            itemLabel="requests"
          />
          </>
        )}
      </div>

      <Modal isOpen={open} onClose={() => !saving && setOpen(false)} title="Submit Regularisation Request" size="md">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label>Date *</label>
            <input type="date" className="form-input" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label>Actual Check-In</label>
              <input type="time" className="form-input" value={form.requestedCheckIn} onChange={(e) => setForm({ ...form, requestedCheckIn: e.target.value })} />
            </div>
            <div className="form-group">
              <label>Actual Check-Out</label>
              <input type="time" className="form-input" value={form.requestedCheckOut} onChange={(e) => setForm({ ...form, requestedCheckOut: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label>Reason *</label>
            <textarea className="form-input" rows={3} required placeholder="e.g., Forgot to check out after client visit..." value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Submitting...' : 'Submit Request'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
