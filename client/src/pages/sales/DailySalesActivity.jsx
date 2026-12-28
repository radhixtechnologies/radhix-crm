import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiActivity,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiExternalLink,
  FiMessageSquare,
  FiPhone,
  FiRefreshCw,
  FiSearch,
  FiTarget,
  FiTrendingUp,
  FiUser,
  FiUsers,
  FiAlertCircle,
} from 'react-icons/fi';
import dayjs from 'dayjs';
import { salesService } from '../../services/salesService';
import { useAuth } from '../../context/AuthContext';
import Loader from '../../components/common/Loader';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import './DailySalesActivity.css';

const getTodayIstYmd = () => {
  const ist = new Date(Date.now() + 5.5 * 3600000);
  return ist.toISOString().slice(0, 10);
};

const shiftYmd = (ymd, deltaDays) => {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
};

const getInitials = (name) => {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

const ACTIVITY_TABS = [
  { value: 'all', label: 'All Work' },
  { value: 'call', label: 'Calls & WhatsApp' },
  { value: 'remark', label: 'Remarks & Notes' },
  { value: 'followup_done', label: 'Follow-ups Done' },
  { value: 'status_change', label: 'Stage Changes' },
  { value: 'followup_scheduled', label: 'Follow-ups Scheduled' },
  { value: 'lead_created', label: 'New Leads Added' },
];

const DailySalesActivity = () => {
  const navigate = useNavigate();
  const { roleSlug, isAdmin, isSuperAdmin } = useAuth();
  const canViewTeam =
    isAdmin ||
    isSuperAdmin ||
    roleSlug === 'sales_manager' ||
    roleSlug?.endsWith('_admin') ||
    roleSlug?.endsWith('_manager');

  const todayYmd = getTodayIstYmd();

  const [preset, setPreset] = useState('today');
  const [dateFrom, setDateFrom] = useState(todayYmd);
  const [dateTo, setDateTo] = useState(todayYmd);
  const [employeeId, setEmployeeId] = useState('');
  const [activityType, setActivityType] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [report, setReport] = useState({
    summary: {
      dateFrom: todayYmd,
      dateTo: todayYmd,
      isPersonalView: !canViewTeam,
      activeReps: 0,
      totalReps: 0,
      leadsTouched: 0,
      remarksLogged: 0,
      callsLogged: 0,
      followUpsCompleted: 0,
      followUpsDue: 0,
      followUpsOverdue: 0,
      qualifiedOrConverted: 0,
      leadsCreated: 0,
    },
    employeesSummary: [],
    timeline: [],
    totalTimeline: 0,
  });

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchActivity = useCallback(async (isFirst = false) => {
    try {
      if (isFirst) setInitialLoading(true);
      else setLoading(true);
      setErrorMessage('');

      const params = {
        dateFrom,
        dateTo,
        activityType,
        ...(employeeId ? { employeeId } : {}),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      };
      const res = await salesService.getDailySalesActivity(params);
      if (res.data?.success && res.data?.data) {
        setReport(res.data.data);
      } else {
        setErrorMessage(res.data?.message || 'Unable to load daily sales activity.');
      }
    } catch (err) {
      console.error('Error loading daily sales activity:', err);
      setErrorMessage(err.response?.data?.message || 'Failed to load daily sales activity.');
    } finally {
      if (isFirst) setInitialLoading(false);
      else setLoading(false);
    }
  }, [dateFrom, dateTo, employeeId, activityType, debouncedSearch]);

  useEffect(() => {
    fetchActivity(initialLoading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo, employeeId, activityType, debouncedSearch]);

  const applyPreset = (key) => {
    const today = getTodayIstYmd();
    setPreset(key);
    if (key === 'today') {
      setDateFrom(today);
      setDateTo(today);
    } else if (key === 'yesterday') {
      const yest = shiftYmd(today, -1);
      setDateFrom(yest);
      setDateTo(yest);
    } else if (key === 'week') {
      setDateFrom(shiftYmd(today, -6));
      setDateTo(today);
    }
  };

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const res = await salesService.exportDailySalesActivityCsv({
        dateFrom,
        dateTo,
        activityType,
        ...(employeeId ? { employeeId } : {}),
        ...(debouncedSearch.trim() ? { search: debouncedSearch.trim() } : {}),
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Daily_Sales_Activity_${dateFrom}_to_${dateTo}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export error:', err);
      alert(err.response?.data?.message || 'Unable to export daily sales report.');
    } finally {
      setExporting(false);
    }
  };

  if (initialLoading) return <Loader />;

  const { summary, employeesSummary, timeline, totalTimeline } = report;
  const selectedEmployeeObj = employeesSummary.find((e) => e.employeeId === employeeId) || null;
  const rangeLabel = dateFrom === dateTo
    ? (dateFrom === todayYmd ? 'Today' : dayjs(dateFrom).format('DD MMM YYYY'))
    : `${dayjs(dateFrom).format('DD MMM')} – ${dayjs(dateTo).format('DD MMM YYYY')}`;

  return (
    <div className="daily-sales-page fade-in">
      <SalesWorkflowStepper active="activity" />
      {/* Header */}
      <div className="daily-sales-header">
        <div className="daily-sales-title-wrap">
          <h1>Daily Sales Activity Tracker</h1>
          <p>
            {canViewTeam
              ? `Real-time log of who worked on which leads, calls, remarks, and follow-ups (${rangeLabel})`
              : `Your daily lead calls, remarks, and follow-up activity (${rangeLabel})`}
          </p>
        </div>

        <div className="daily-sales-header-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/sales/followups')}
          >
            <FiClock /> Follow-ups
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => navigate('/sales/leads')}
          >
            <FiUsers /> All Leads
          </button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={handleExportCsv}
            disabled={exporting || loading}
          >
            <FiDownload /> {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => fetchActivity(false)}
            disabled={loading}
          >
            <FiRefreshCw /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Date Preset & Range Bar */}
      <div className="daily-sales-command-bar">
        <div className="daily-preset-pills">
          {[
            { key: 'today', label: 'Today' },
            { key: 'yesterday', label: 'Yesterday' },
            { key: 'week', label: 'Last 7 Days' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              className={`daily-preset-pill ${preset === item.key ? 'is-active' : ''}`}
              onClick={() => applyPreset(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="daily-date-inputs">
          <FiCalendar style={{ color: '#2563eb' }} />
          <input
            type="date"
            aria-label="Activity start date"
            className="daily-date-input"
            value={dateFrom}
            onChange={(e) => {
              const val = e.target.value;
              setPreset('custom');
              setDateFrom(val || todayYmd);
              if (!dateTo || val > dateTo) setDateTo(val || todayYmd);
            }}
          />
          <span style={{ color: '#64748b', fontWeight: 600 }}>to</span>
          <input
            type="date"
            aria-label="Activity end date"
            className="daily-date-input"
            value={dateTo}
            onChange={(e) => {
              const val = e.target.value;
              setPreset('custom');
              setDateTo(val || dateFrom);
            }}
          />
        </div>
      </div>

      {errorMessage && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: '16px' }}>
          <FiAlertCircle style={{ marginRight: '8px' }} /> {errorMessage}
        </div>
      )}

      {/* KPI Strip */}
      <div className="daily-kpi-grid">
        <div className="daily-kpi-card">
          <div className="daily-kpi-icon" style={{ background: 'linear-gradient(135deg, #2563eb, #1d4ed8)' }}>
            <FiTarget />
          </div>
          <div>
            <div className="daily-kpi-value">{summary.leadsTouched}</div>
            <div className="daily-kpi-label">Leads Worked On</div>
            <div className="daily-kpi-sub">
              {canViewTeam ? `${summary.activeReps}/${summary.totalReps} reps active` : 'Unique leads touched'}
            </div>
          </div>
        </div>

        <div className="daily-kpi-card">
          <div className="daily-kpi-icon" style={{ background: 'linear-gradient(135deg, #7c3aed, #6d28d9)' }}>
            <FiMessageSquare />
          </div>
          <div>
            <div className="daily-kpi-value">{summary.remarksLogged}</div>
            <div className="daily-kpi-label">Remarks &amp; Calls</div>
            <div className="daily-kpi-sub">{summary.callsLogged} calls / WhatsApp / meetings</div>
          </div>
        </div>

        <div className="daily-kpi-card">
          <div className="daily-kpi-icon" style={{ background: 'linear-gradient(135deg, #16a34a, #15803d)' }}>
            <FiCheckCircle />
          </div>
          <div>
            <div className="daily-kpi-value">{summary.followUpsCompleted}</div>
            <div className="daily-kpi-label">Follow-ups Done</div>
            <div className="daily-kpi-sub">{summary.followUpsDue} still due in range</div>
          </div>
        </div>

        <div className="daily-kpi-card">
          <div className="daily-kpi-icon" style={{ background: 'linear-gradient(135deg, #ef4444, #dc2626)' }}>
            <FiClock />
          </div>
          <div>
            <div className="daily-kpi-value">{summary.followUpsOverdue}</div>
            <div className="daily-kpi-label">Overdue Backlog</div>
            <div className="daily-kpi-sub">Needs immediate callback</div>
          </div>
        </div>

        <div className="daily-kpi-card">
          <div className="daily-kpi-icon" style={{ background: 'linear-gradient(135deg, #f59e0b, #d97706)' }}>
            <FiTrendingUp />
          </div>
          <div>
            <div className="daily-kpi-value">{summary.qualifiedOrConverted}</div>
            <div className="daily-kpi-label">Qualified / Won</div>
            <div className="daily-kpi-sub">{summary.leadsCreated} new lead(s) added</div>
          </div>
        </div>
      </div>

      {/* Employee Scorecard Grid (Managers / Admins) */}
      {canViewTeam && employeesSummary.length > 0 && (
        <section className="daily-team-section">
          <div className="daily-section-head">
            <span className="daily-section-title">
              <FiUser /> Salesperson Daily Scorecard (Click card to inspect their leads)
            </span>
            {employeeId && (
              <button
                type="button"
                className="daily-preset-pill"
                onClick={() => setEmployeeId('')}
              >
                Show All Employees ({employeesSummary.length})
              </button>
            )}
          </div>

          <div className="daily-team-grid">
            {employeesSummary.map((emp) => {
              const isSelected = employeeId === emp.employeeId;
              const isActiveRep = emp.leadsTouched > 0 || emp.remarksLogged > 0 || emp.followUpsCompleted > 0 || emp.leadsCreated > 0;
              return (
                <button
                  key={emp.employeeId || emp.name}
                  type="button"
                  className={`daily-emp-card ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => setEmployeeId(isSelected ? '' : emp.employeeId)}
                >
                  <div className="daily-emp-top">
                    <div className="daily-emp-identity">
                      <div className="daily-emp-avatar">{getInitials(emp.name)}</div>
                      <div style={{ minWidth: 0 }}>
                        <div className="daily-emp-name">{emp.name}</div>
                        <div className="daily-emp-meta">{emp.designation || emp.code || 'Sales Team'}</div>
                      </div>
                    </div>
                    <span className={`daily-emp-status-dot ${isActiveRep ? 'is-active' : 'is-idle'}`}>
                      {isActiveRep ? 'Active' : 'No Logs'}
                    </span>
                  </div>

                  <div className="daily-emp-metrics">
                    <div className="daily-emp-metric-box">
                      <strong>{emp.leadsTouched}</strong>
                      <span>Touched</span>
                    </div>
                    <div className="daily-emp-metric-box">
                      <strong>{emp.remarksLogged}</strong>
                      <span>Notes</span>
                    </div>
                    <div className="daily-emp-metric-box">
                      <strong style={{ color: '#15803d' }}>{emp.followUpsCompleted}</strong>
                      <span>Done</span>
                    </div>
                    <div className="daily-emp-metric-box">
                      <strong style={{ color: emp.followUpsOverdue > 0 ? '#dc2626' : '#0f172a' }}>
                        {emp.followUpsOverdue}
                      </strong>
                      <span>Late</span>
                    </div>
                  </div>

                  <div className="daily-emp-footer">
                    <span>Added: <strong>{emp.leadsCreated}</strong></span>
                    <span>
                      {emp.lastActiveAt
                        ? `Last active: ${dayjs(emp.lastActiveAt).format('hh:mm A')}`
                        : 'No activity in range'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Filter Toolbar */}
      <div className="daily-filter-bar">
        <div className="daily-type-pills">
          {ACTIVITY_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`daily-type-pill ${activityType === tab.value ? 'is-active' : ''}`}
              onClick={() => setActivityType(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="daily-search-row">
          {canViewTeam && (
            <select
              className="daily-date-input"
              aria-label="Filter timeline by salesperson"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">All Salespeople</option>
              {employeesSummary.map((emp) => (
                <option key={emp.employeeId} value={emp.employeeId}>
                  {emp.name}
                </option>
              ))}
            </select>
          )}

          <div className="daily-search-input-wrap">
            <FiSearch />
            <input
              type="text"
              placeholder="Search lead, phone, remark..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Proof-of-Work Timeline */}
      <div className="daily-timeline-card">
        <div style={{
          padding: '13px 18px',
          borderBottom: '1px solid #e2e8f0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '14px' }}>
            <FiActivity style={{ color: '#2563eb' }} />
            <span>
              {selectedEmployeeObj
                ? `${selectedEmployeeObj.name}'s Activity Log (${totalTimeline})`
                : `Team Work Timeline (${totalTimeline})`}
            </span>
          </div>
          {totalTimeline > timeline.length && (
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              Showing latest {timeline.length} of {totalTimeline} activities (export CSV for all)
            </span>
          )}
        </div>

        {timeline.length === 0 ? (
          <div className="daily-empty-state">
            <FiActivity size={36} style={{ color: '#94a3b8' }} />
            <h3>No activity logged for this filter</h3>
            <p>
              {activityType === 'all' && summary.leadsCreated > 0
                ? `${summary.leadsCreated} new lead(s) were added on this date, with no call remarks yet.`
                : 'Try selecting another date, employee, or "Last 7 Days" above.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
              {activityType === 'all' && summary.leadsCreated > 0 && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setActivityType('lead_created')}
                >
                  View {summary.leadsCreated} New Lead(s)
                </button>
              )}
              {preset !== 'week' && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => applyPreset('week')}
                >
                  Show Last 7 Days
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="daily-timeline-scroll">
            <table className="daily-timeline-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Salesperson</th>
                  <th>Lead / Client</th>
                  <th>Action</th>
                  <th>Remark &amp; Details</th>
                  <th>Stage / Next Follow-up</th>
                  <th style={{ textAlign: 'right' }}>Open</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((item) => (
                  <tr key={item.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700 }}>{dayjs(item.timestamp).format('hh:mm A')}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b' }}>{dayjs(item.timestamp).format('DD MMM')}</div>
                    </td>

                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {item.actorName}
                    </td>

                    <td>
                      <button
                        type="button"
                        className="daily-lead-link"
                        onClick={() => navigate(item.entityUrl || '/sales/leads')}
                      >
                        {item.leadName || 'Lead'}
                      </button>
                      <div className="daily-lead-meta">
                        {item.leadPhone && (
                          <a
                            href={`tel:${String(item.leadPhone).replace(/[^\d+]/g, '')}`}
                            className="daily-phone-link"
                            onClick={(e) => e.stopPropagation()}
                            title={`Call ${item.leadPhone}`}
                          >
                            <FiPhone size={11} /> {item.leadPhone}
                          </a>
                        )}
                        {item.leadCompany && <span>{item.leadCompany}</span>}
                      </div>
                    </td>

                    <td>
                      <span className={`daily-action-badge type-${item.activityType || 'remark'}`}>
                        {item.channelLabel}
                      </span>
                      {item.outcome && (
                        <div className="daily-outcome-text">
                          Outcome: {item.outcome}
                        </div>
                      )}
                    </td>

                    <td className="daily-remark-cell">
                      <div className="daily-remark-text">
                        {item.content || <span className="daily-remark-empty">No notes written</span>}
                      </div>
                    </td>

                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span
                        className={`ep-status-badge status-${item.leadStatus === 'converted' || item.leadStatus === 'qualified' ? 'active' : 'inactive'}`}
                        style={{ textTransform: 'capitalize' }}
                      >
                        {item.leadStatus || 'new'}
                      </span>
                      {item.nextFollowUpDate && (
                        <div style={{ fontSize: '11.5px', color: '#2563eb', fontWeight: 600, marginTop: '4px' }}>
                          Next: {dayjs(item.nextFollowUpDate).format('DD MMM YYYY')}
                          {item.nextFollowUpTime ? ` ${item.nextFollowUpTime}` : ''}
                        </div>
                      )}
                    </td>

                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => navigate(item.entityUrl || '/sales/leads')}
                        title="Open lead details"
                      >
                        <FiExternalLink size={13} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default DailySalesActivity;
