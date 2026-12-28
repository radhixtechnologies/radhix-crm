import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiPlus, FiCalendar, FiClock, FiCheckCircle,
  FiAlertCircle, FiUsers, FiTrendingUp, FiUser, FiPhone, FiDownload, FiActivity
} from 'react-icons/fi';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import { employeeService } from '../../services/employeeService';
import { useAuth } from '../../context/AuthContext';
import FollowupTable from '../../components/Sales/FollowupTable';
import ScheduleFollowUpModal from '../../components/Sales/ScheduleFollowUpModal';
import CallingQueueModal from '../../components/Sales/CallingQueueModal';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import Loader from '../../components/common/Loader';
import '../../styles/sales/followups.css';

const FollowupList = () => {
  const navigate = useNavigate();
  const { roleSlug, isAdmin, isSuperAdmin } = useAuth();
  const canViewTeamTracker =
    isAdmin ||
    isSuperAdmin ||
    roleSlug === 'sales_manager' ||
    roleSlug?.endsWith('_admin') ||
    roleSlug?.endsWith('_manager');

  const [followups, setFollowups] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({
    status: '',
    type: '',
    search: '',
    bucket: '',
    assignedTo: '',
    dateFrom: '',
    dateTo: '',
    dateMode: 'scheduled',
  });
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 0 });
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showCallingQueue, setShowCallingQueue] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [selectedFollowups, setSelectedFollowups] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [summaryStats, setSummaryStats] = useState({
    total: 0,
    pending: 0,
    completed: 0,
    overdue: 0,
    dueToday: 0,
    upcoming: 0,
    owners: 0,
    byEmployee: [],
  });
  const [errorMessage, setErrorMessage] = useState('');

  const fetchSummary = useCallback(async () => {
    try {
      const params = {};
      if (filters.type) params.type = filters.type;
      if (filters.assignedTo) params.assignedTo = filters.assignedTo;
      const response = await salesService.getFollowUpsSummary(params);
      if (response.data?.success) setSummaryStats(response.data.data);
    } catch (error) {
      console.error('Error fetching follow-up summary:', error);
      setErrorMessage(error.response?.data?.message || 'Unable to load follow-up summary.');
    }
  }, [filters.type, filters.assignedTo]);

  const fetchFollowUps = useCallback(async (isInitialLoad = false) => {
    try {
      if (isInitialLoad) setInitialLoading(true);
      else setLoading(true);

      const params = { page: pagination.page, limit: pagination.limit, ...filters };
      const res = await salesService.getFollowUps(params);
      const normalized = normalizeSalesListResponse(res);
      if (normalized.success) {
        setErrorMessage('');
        setFollowups(normalized.data || []);
        setPagination((prev) => ({
          ...prev,
          page: normalized.page,
          limit: normalized.limit,
          total: normalized.total,
          pages: normalized.pages,
        }));
      }
    } catch (error) {
      console.error('Error fetching follow-ups:', error);
      setErrorMessage(error.response?.data?.message || 'Unable to load follow-ups. Please try again.');
    } finally {
      if (isInitialLoad) setInitialLoading(false);
      else setLoading(false);
    }
  }, [pagination.page, pagination.limit, filters]);

  useEffect(() => {
    fetchFollowUps(true);
    if (canViewTeamTracker) {
      salesService.getFollowUpAssignees()
        .then((res) => {
          const raw = res.data?.data;
          if (res.data?.success) setEmployees(Array.isArray(raw) ? raw : (raw?.employees || []));
        })
        .catch(() => {
          employeeService.getEmployees({ limit: 200 })
            .then((res) => {
              const raw = res.data?.data;
              if (res.data?.success) setEmployees(Array.isArray(raw) ? raw : (raw?.employees || []));
            })
            .catch(() => {});
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchSummary();
  }, [fetchSummary]);

  useEffect(() => {
    if (initialLoading) return;
    const timeout = setTimeout(() => {
      fetchFollowUps(false);
    }, filters.search ? 450 : 200);
    return () => clearTimeout(timeout);
  }, [pagination.page, filters, initialLoading, fetchFollowUps]);

  const handleRefreshAll = async () => {
    await Promise.all([fetchFollowUps(false), fetchSummary()]);
  };

  const handleBulkComplete = async () => {
    if (selectedFollowups.length === 0) return;
    try {
      setBulkProcessing(true);
      const results = await Promise.allSettled(
        selectedFollowups.map((id) => salesService.updateFollowUp(id, { status: 'completed' }))
      );
      const failedIds = [];
      let firstError = '';
      results.forEach((r, idx) => {
        if (r.status === 'rejected') {
          failedIds.push(selectedFollowups[idx]);
          if (!firstError) firstError = r.reason?.response?.data?.message || '';
        }
      });
      setSelectedFollowups(failedIds);
      if (failedIds.length < selectedFollowups.length) {
        await handleRefreshAll();
      }
      if (failedIds.length > 0) {
        alert(firstError || `Failed to complete ${failedIds.length} follow-up(s)`);
      }
    } catch (err) {
      console.error('Error completing followups:', err);
      alert(err?.response?.data?.message || 'Failed to complete some follow-ups');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedFollowups.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedFollowups.length} selected follow-up(s)?`)) return;
    try {
      setBulkProcessing(true);
      const results = await Promise.allSettled(
        selectedFollowups.map((id) => salesService.deleteFollowUp(id))
      );
      const failedIds = [];
      let firstError = '';
      results.forEach((r, idx) => {
        if (r.status === 'rejected') {
          failedIds.push(selectedFollowups[idx]);
          if (!firstError) firstError = r.reason?.response?.data?.message || '';
        }
      });
      setSelectedFollowups(failedIds);
      if (failedIds.length < selectedFollowups.length) {
        await handleRefreshAll();
      }
      if (failedIds.length > 0) {
        alert(firstError || `Failed to delete ${failedIds.length} follow-up(s)`);
      }
    } catch (err) {
      console.error('Error deleting followups:', err);
      alert(err?.response?.data?.message || 'Failed to delete some follow-ups');
    } finally {
      setBulkProcessing(false);
    }
  };

  const applyFilterPatch = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const res = await salesService.exportFollowUpsCsv(filters);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Followups_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export follow-ups failed:', err);
      alert('Failed to export follow-ups CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const openQueueCount = (summaryStats.overdue || 0) + (summaryStats.dueToday || 0);

  return (
    <div className="followup-list-page fade-in">
      <SalesWorkflowStepper active="followups" />
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 className="page-title">Follow-ups &amp; Reminders</h1>
          <p className="page-subtitle">Track which employee is following up with each client, remarks, and next callback schedule</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/sales/daily-activity')}
            style={{ borderColor: '#0284c7', color: '#0369a1', backgroundColor: '#f0f9ff', fontWeight: 600 }}
          >
            <FiActivity /> Daily Activity Log
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleExportCsv}
            disabled={exportingCsv}
          >
            <FiDownload /> {exportingCsv ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setShowCallingQueue(true)}
            style={{
              background: 'linear-gradient(135deg, #059669 0%, #047857 100%)',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
            }}
          >
            <FiPhone /> Start Calling Queue {openQueueCount > 0 ? `(${openQueueCount})` : ''}
          </button>
          <button className="btn btn-primary" onClick={() => setShowScheduleModal(true)}>
            <FiPlus /> Schedule Follow-up
          </button>
        </div>
      </div>

      {/* Pulse Panel */}
      <div className="followup-pulse-panel">
        <div className="pulse-copy">
          <span className="pulse-kicker">Sales Follow-up Command Center</span>
          <h2>
            {summaryStats.overdue
              ? `${summaryStats.overdue} follow-up(s) need attention`
              : summaryStats.dueToday
                ? `${summaryStats.dueToday} follow-up(s) due today`
                : 'Follow-up momentum is on track'}
          </h2>
        </div>
        <div className="pulse-meta">
          <div className="pulse-meta-item" style={{ cursor: 'pointer' }} onClick={() => applyFilterPatch({ bucket: 'today', status: '', dateFrom: '' })}>
            <FiClock />
            <span>{summaryStats.dueToday} due today</span>
          </div>
          <div className="pulse-meta-item">
            <FiTrendingUp />
            <span>{summaryStats.dueToday + summaryStats.upcoming} due this week</span>
          </div>
          <div className="pulse-meta-item">
            <FiUsers />
            <span>{summaryStats.owners} employees active</span>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="workspace-metrics" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '20px',
      }}>
        <div
          onClick={() => applyFilterPatch({ status: '', bucket: '', dateFrom: '' })}
          style={{
            background: 'white',
            border: !filters.status && !filters.bucket ? '1.5px solid #3b82f6' : '1px solid #e5e7eb',
            borderRadius: '12px',
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px',
          }}>
            <FiCalendar />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summaryStats.total}</div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>Total Follow-ups</div>
          </div>
        </div>

        <div
          onClick={() => applyFilterPatch({ status: 'pending', bucket: '', dateFrom: '' })}
          style={{
            background: 'white',
            border: filters.status === 'pending' ? '1.5px solid #d97706' : '1px solid #e5e7eb',
            borderRadius: '12px',
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px',
          }}>
            <FiClock />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summaryStats.pending}</div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>Pending</div>
          </div>
        </div>

        <div
          onClick={() => applyFilterPatch({ status: 'completed', bucket: '', dateFrom: '' })}
          style={{
            background: 'white',
            border: filters.status === 'completed' ? '1.5px solid #16a34a' : '1px solid #e5e7eb',
            borderRadius: '12px',
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px',
          }}>
            <FiCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summaryStats.completed}</div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>Completed</div>
          </div>
        </div>

        <div
          onClick={() => applyFilterPatch({ bucket: 'overdue', status: '', dateFrom: '' })}
          style={{
            background: 'white',
            border: filters.bucket === 'overdue' ? '1.5px solid #dc2626' : '1px solid #e5e7eb',
            borderRadius: '12px',
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: '16px',
            cursor: 'pointer',
          }}
        >
          <div style={{
            width: '46px', height: '46px', borderRadius: '12px',
            background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px',
          }}>
            <FiAlertCircle />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summaryStats.overdue}</div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>Overdue</div>
          </div>
        </div>
      </div>

      {/* Team / Employee Workload Strip */}
      {canViewTeamTracker && Array.isArray(summaryStats.byEmployee) && summaryStats.byEmployee.length > 0 && (
        <div className="employee-tracker-bar">
          <div className="employee-tracker-head">
            <span className="employee-tracker-title">
              <FiUser size={14} /> Employee Follow-up Tracker
            </span>
            {filters.assignedTo && (
              <button
                type="button"
                className="tracker-reset-btn"
                onClick={() => applyFilterPatch({ assignedTo: '' })}
              >
                Show All Employees
              </button>
            )}
          </div>
          <div className="employee-tracker-pills">
            {summaryStats.byEmployee.map((emp) => {
              const isActive = filters.assignedTo === emp.employeeId;
              return (
                <button
                  type="button"
                  key={emp.employeeId}
                  onClick={() => applyFilterPatch({ assignedTo: isActive ? '' : emp.employeeId })}
                  className={`employee-tracker-pill ${isActive ? 'is-active' : ''}`}
                >
                  <strong>{emp.name}</strong>
                  <span className="tracker-counts">
                    {emp.overdue > 0 && <em className="tc-overdue">{emp.overdue} late</em>}
                    {emp.dueToday > 0 && <em className="tc-today">{emp.dueToday} today</em>}
                    <em className="tc-pending">{emp.pending} open</em>
                    <em className="tc-done">{emp.completed} done</em>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Unified Command Filter Bar */}
      <SalesFilterBar
        searchValue={filters.search}
        onSearchChange={(val) => applyFilterPatch({ search: val })}
        searchPlaceholder="Search lead/client name, phone, company, or remark..."
        quickFilters={[
          { id: 'all', label: 'All Follow-ups', active: !filters.type && !filters.bucket, onClick: () => applyFilterPatch({ type: '', bucket: '' }) },
          { id: 'lead', label: 'Leads', active: filters.type === 'lead', onClick: () => applyFilterPatch({ type: filters.type === 'lead' ? '' : 'lead' }) },
          { id: 'deal', label: 'Deals', active: filters.type === 'deal', onClick: () => applyFilterPatch({ type: filters.type === 'deal' ? '' : 'deal' }) },
          { id: 'client', label: 'Clients', active: filters.type === 'client', onClick: () => applyFilterPatch({ type: filters.type === 'client' ? '' : 'client' }) },
          { id: 'overdue', label: 'Overdue', tone: 'danger', count: summaryStats.overdue, active: filters.bucket === 'overdue', onClick: () => applyFilterPatch({ bucket: filters.bucket === 'overdue' ? '' : 'overdue', dateFrom: '', dateTo: '' }) },
          { id: 'today', label: 'Due Today', tone: 'warning', count: summaryStats.dueToday, active: filters.bucket === 'today', onClick: () => applyFilterPatch({ bucket: filters.bucket === 'today' ? '' : 'today', dateFrom: '', dateTo: '' }) },
        ]}
        filters={[
          ...(canViewTeamTracker
            ? [
                {
                  key: 'assignedTo',
                  label: 'Employee',
                  value: filters.assignedTo,
                  onChange: (val) => applyFilterPatch({ assignedTo: val }),
                  options: [
                    { value: '', label: 'All Employees' },
                    ...employees.map((emp) => ({ value: emp._id, label: emp.user?.name || emp.employeeId })),
                  ],
                },
              ]
            : []),
          {
            key: 'status',
            label: 'Status',
            value: filters.status,
            onChange: (val) => applyFilterPatch({ status: val }),
            options: [
              { value: '', label: 'All Statuses' },
              { value: 'pending', label: 'Pending' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
              { value: 'overdue', label: 'Overdue' },
            ],
          },
          {
            key: 'bucket',
            label: 'Schedule Bucket',
            value: filters.bucket,
            onChange: (val) => applyFilterPatch({ bucket: val, dateFrom: '', dateTo: '' }),
            options: [
              { value: '', label: 'All Dates' },
              { value: 'today', label: 'Due Today' },
              { value: 'overdue', label: 'Overdue' },
              { value: 'upcoming', label: 'Upcoming' },
            ],
          },
        ]}
        dateRange={{
          dateField: filters.dateMode,
          dateFieldOptions: [
            { value: 'scheduled', label: 'Scheduled Date' },
            { value: 'completed', label: 'Completed Date' },
          ],
          onDateFieldChange: (val) => applyFilterPatch({ dateMode: val }),
          dateFrom: filters.dateFrom,
          dateTo: filters.dateTo,
          onDateFromChange: (val) => applyFilterPatch({ dateFrom: val, bucket: val ? '' : filters.bucket }),
          onDateToChange: (val) => applyFilterPatch({ dateTo: val, bucket: val ? '' : filters.bucket }),
        }}
        activeChips={[
          ...(filters.search ? [{ key: 'search', label: 'Search', value: filters.search, onRemove: () => applyFilterPatch({ search: '' }) }] : []),
          ...(filters.type ? [{ key: 'type', label: 'Type', value: filters.type, onRemove: () => applyFilterPatch({ type: '' }) }] : []),
          ...(filters.status ? [{ key: 'status', label: 'Status', value: filters.status, onRemove: () => applyFilterPatch({ status: '' }) }] : []),
          ...(filters.bucket ? [{ key: 'bucket', label: 'Bucket', value: filters.bucket, onRemove: () => applyFilterPatch({ bucket: '' }) }] : []),
          ...(filters.assignedTo ? [{ key: 'emp', label: 'Employee', value: employees.find((e) => e._id === filters.assignedTo)?.user?.name || 'Selected', onRemove: () => applyFilterPatch({ assignedTo: '' }) }] : []),
          ...(filters.dateFrom ? [{ key: 'from', label: 'From', value: filters.dateFrom, onRemove: () => applyFilterPatch({ dateFrom: '' }) }] : []),
          ...(filters.dateTo ? [{ key: 'to', label: 'To', value: filters.dateTo, onRemove: () => applyFilterPatch({ dateTo: '' }) }] : []),
        ]}
        onClearAll={() =>
          applyFilterPatch({ status: '', type: '', search: '', bucket: '', assignedTo: '', dateFrom: '', dateTo: '', dateMode: 'scheduled' })
        }
        totalCount={pagination.total || followups.length}
        resultLabel={(pagination.total || followups.length) === 1 ? 'follow-up' : 'follow-ups'}
      />

      {errorMessage && <div className="alert alert-error" role="alert">{errorMessage}</div>}

      {/* Bulk Selection Bar */}
      {selectedFollowups.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          borderRadius: '10px',
          marginBottom: '16px',
          color: 'white',
          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ background: '#3b82f6', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 700 }}>
              {selectedFollowups.length} Selected
            </span>
            <span style={{ fontSize: '13px', color: '#cbd5e1' }}>Manage selected follow-up records</span>
            <button
              onClick={() => setSelectedFollowups([])}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '12px', textDecoration: 'underline', cursor: 'pointer' }}
            >
              Deselect All
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-sm"
              onClick={handleBulkComplete}
              disabled={bulkProcessing}
              style={{ background: '#10b981', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
            >
              Mark Completed ({selectedFollowups.length})
            </button>
            <button
              className="btn btn-sm"
              onClick={handleBulkDelete}
              disabled={bulkProcessing}
              style={{ background: '#ef4444', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
            >
              Delete ({selectedFollowups.length})
            </button>
          </div>
        </div>
      )}

      {initialLoading ? (
        <Loader />
      ) : (
        <div className="page-content">
          <div style={{ position: 'relative' }}>
            {loading && (
              <div style={{
                position: 'absolute',
                top: 0, left: 0, right: 0, bottom: 0,
                backgroundColor: 'rgba(255, 255, 255, 0.8)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                zIndex: 10, borderRadius: '8px', minHeight: '200px',
              }}>
                <Loader />
              </div>
            )}
            <FollowupTable
              followups={followups}
              selectedFollowups={selectedFollowups}
              onSelectFollowups={setSelectedFollowups}
              pagination={pagination}
              onPageChange={(page) => setPagination({ ...pagination, page })}
              onRefresh={handleRefreshAll}
            />
          </div>
        </div>
      )}

      <ScheduleFollowUpModal
        isOpen={showScheduleModal}
        onClose={() => setShowScheduleModal(false)}
        onSuccess={async () => {
          setShowScheduleModal(false);
          await handleRefreshAll();
        }}
      />

      <CallingQueueModal
        isOpen={showCallingQueue}
        onClose={() => setShowCallingQueue(false)}
        initialFilterAssignedTo={filters.assignedTo}
        onQueueUpdated={handleRefreshAll}
      />
    </div>
  );
};

export default FollowupList;
