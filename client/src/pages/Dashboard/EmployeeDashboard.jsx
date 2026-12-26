import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { employeeService } from '../../services/employeeService';
import { useQuickActions } from '../../context/QuickActionsContext';
import { useAuth } from '../../context/AuthContext';
import {
  FiAlertCircle,
  FiClock,
  FiCalendar,
  FiCheckCircle,
  FiFileText,
  FiTrendingUp,
  FiEdit,
  FiBriefcase,
  FiX,
  FiMenu,
  FiZap,
  FiActivity,
  FiShield,
  FiAward,
  FiLogIn,
  FiLogOut,
} from 'react-icons/fi';
import Loader from '../../components/common/Loader';
import { formatCurrency, formatNumber, formatDate } from '../../utils/format';
import EmployeeQuickActions from '../../components/dashboard/EmployeeQuickActions';
import RevenueBarChart from '../../components/dashboard/Charts/RevenueBarChart';
import SatisfactionAreaChart from '../../components/dashboard/Charts/SatisfactionAreaChart';
import VisitorInsightsLineChart from '../../components/dashboard/Charts/VisitorInsightsLineChart';
import KPIBadge from '../../components/dashboard/KPIBadge';
import '../../styles/dashboard/employee-dashboard.css';
import '../../styles/infinity-edition.css';

const EmployeeDashboard = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {  hasModuleAccess } = useAuth();
  const { isOpen: quickActionsOpen, toggleQuickActions, closeQuickActions } = useQuickActions();
  const [loading, setLoading] = useState(true);
  const [employeeData, setEmployeeData] = useState(null);
  const [dashboardError, setDashboardError] = useState(() => location.state?.accessError || '');
  const [activeTab, setActiveTab] = useState('summary');
  const [attendanceBusy, setAttendanceBusy] = useState(false);

  useEffect(() => {
    if (location.state?.accessError) {
      setDashboardError(location.state.accessError);
    }
  }, [location.state]);

  useEffect(() => {
    fetchEmployeeDashboard();
  }, []);

  const fetchEmployeeDashboard = async ({ clearNotice = false } = {}) => {
    try {
      setLoading(true);
      const response = await employeeService.getEmployeeDashboard();
      if (response.data?.success) {
        if (clearNotice) {
          setDashboardError('');
        }
        setEmployeeData(response.data.data);
      } else {
        setDashboardError(response.data?.message || 'Unable to load dashboard metrics.');
        setEmployeeData({
          employeeId: null,
          attendance: null,
          tasks: { pending: 0, list: [] },
          leaveBalance: null,
          recentLeaves: [],
          salarySlip: null,
          performance: null,
          recentTimesheets: [],
        });
      }
    } catch (error) {
      console.error('Error fetching employee dashboard:', error);
      const errMsg =
        error.response?.data?.message ||
        (error.code === 'ERR_NETWORK' ? 'Cannot connect to backend API server. Please ensure the server is running.' : 'Unable to load dashboard metrics.');
      setDashboardError(errMsg);
      setEmployeeData({
        employeeId: null,
        attendance: null,
        tasks: { pending: 0, list: [] },
        leaveBalance: null,
        recentLeaves: [],
        salarySlip: null,
        performance: null,
        recentTimesheets: [],
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <Loader />;

  if (!employeeData) return <Loader />;

  const { attendance, tasks, leaveBalance, recentLeaves, salarySlip, salarySlips, performance, leaveUsageTrend } = employeeData;

  const todayRecord = attendance?.today || null;
  const todayStatus = todayRecord?.status || 'Not Checked In';
  const todayHours = todayRecord?.hoursWorked ?? 0;
  const hasCheckedInToday = Boolean(todayRecord?.checkIn || ['present', 'late', 'wfh', 'half-day'].includes(todayStatus));
  const hasCheckedOutToday = Boolean(todayRecord?.checkOut);
  const monthlyHours = attendance?.monthlyHours ?? 0;
  const monthlyDays = attendance?.monthlyDays ?? 0;
  const pendingTasks = tasks?.pending ?? 0;
  const totalTasks = tasks?.list?.length ?? 0;
  const annualLeave = leaveBalance?.annual ?? 0;
  const casualLeave = leaveBalance?.casual ?? 0;
  const sickLeave = leaveBalance?.sick ?? 0;
  const displaySlips = Array.isArray(salarySlips) && salarySlips.length > 0 ? salarySlips : (salarySlip ? [salarySlip] : []);

  const handleQuickAttendanceToggle = async () => {
    try {
      setAttendanceBusy(true);
      if (!hasCheckedInToday) {
        await employeeService.checkInSelf({ status: 'present' });
      } else if (!hasCheckedOutToday) {
        await employeeService.checkOutSelf({});
      }
      await fetchEmployeeDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to update attendance');
    } finally {
      setAttendanceBusy(false);
    }
  };

  return (
    <div className="superadmin-dashboard-new">
      <div className="page-content">
        {/* Compact Header Section */}
        <header className="ep-header">
          <div className="ep-identity">
            <div className="ep-avatar-placeholder"><FiTrendingUp /></div>
            <div className="ep-info-row">
              <div className="ep-name-row">
                <h1 className="ep-name">My Dashboard</h1>
                <span className="ep-status-badge status-active">Employee Portal</span>
              </div>
              <div className="ep-meta-row">
                <div className="ep-meta-item">
                  <FiClock />{' '}
                  {hasCheckedInToday
                    ? `Logged: ${todayHours}h${hasCheckedOutToday ? ' (Done)' : ' (Active)'}`
                    : 'Check-in Pending'}
                </div>
                <div className="ep-meta-item"><FiCheckCircle /> Tasks: {pendingTasks}</div>
                <div className="ep-meta-item"><FiShield /> Secure Connection</div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {!hasCheckedInToday ? (
              <button className="btn-primary-sm" onClick={handleQuickAttendanceToggle} disabled={attendanceBusy}>
                <FiLogIn /> {attendanceBusy ? 'Checking In...' : 'Check In'}
              </button>
            ) : !hasCheckedOutToday ? (
              <button className="btn-outline-sm" onClick={handleQuickAttendanceToggle} disabled={attendanceBusy}>
                <FiLogOut /> {attendanceBusy ? 'Checking Out...' : 'Check Out'}
              </button>
            ) : null}
            <button className="btn-outline-sm" onClick={() => navigate('/employees/my-attendance')}><FiClock /> My Attendance</button>
            <button className="btn-outline-sm" onClick={() => fetchEmployeeDashboard({ clearNotice: true })}><FiActivity /> Sync Data</button>
            <button className="btn-primary-sm" onClick={toggleQuickActions}><FiZap /> Quick Actions</button>
          </div>
        </header>

        {dashboardError && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              margin: '0 0 16px',
              padding: '12px 16px',
              borderRadius: '10px',
              background: '#fef3c7',
              border: '1px solid #fcd34d',
              color: '#92400e',
              fontSize: '13px',
              fontWeight: 500,
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FiAlertCircle size={16} />
              {dashboardError}
            </span>
            <button
              type="button"
              onClick={() => setDashboardError('')}
              style={{ background: 'transparent', border: 'none', color: '#92400e', cursor: 'pointer', display: 'flex' }}
              aria-label="Dismiss notice"
            >
              <FiX size={16} />
            </button>
          </div>
        )}

        {/* Tab Navigation */}
        <nav className="ep-tabs-container">
          <div className="ep-tabs-list">
            {[
              { id: 'summary', label: 'Summary' },
              { id: 'attendance', label: 'Attendance' },
              { id: 'tasks', label: 'Tasks' },
              { id: 'leaves', label: 'Leaves' },
              { id: 'payroll', label: 'Payroll' },
              ...(hasModuleAccess('sales') ? [{ id: 'sales', label: 'Sales' }] : []),
              ...(hasModuleAccess('marketing') ? [{ id: 'marketing', label: 'Marketing' }] : []),
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`ep-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </nav>

        {/* Dynamic KPI Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '16px',
          marginBottom: '24px'
        }}>
          {activeTab === 'summary' && (
            <>
              <KPIBadge icon={<FiClock />} label="Today's Hours" value={`${todayHours}h`} color="orange" />
              <KPIBadge icon={<FiTrendingUp />} label="Monthly Hours" value={`${monthlyHours}h`} color="blue" />
              <KPIBadge icon={<FiCheckCircle />} label="Pending Tasks" value={formatNumber(pendingTasks)} color="green" />
              <KPIBadge icon={<FiCalendar />} label="Leave Balance" value={formatNumber(annualLeave + casualLeave + sickLeave)} color="purple" />
            </>
          )}
          {activeTab === 'attendance' && (
            <>
              <KPIBadge icon={<FiClock />} label="Total Hours" value={`${monthlyHours}h`} color="blue" />
              <KPIBadge icon={<FiCalendar />} label="Active Days" value={formatNumber(monthlyDays)} color="green" />
              <KPIBadge icon={<FiTrendingUp />} label="Avg Hours" value={`${Math.round(monthlyHours / (monthlyDays || 1))}h`} color="indigo" />
              <KPIBadge icon={<FiCheckCircle />} label="Status" value={todayStatus.toUpperCase()} color="orange" />
            </>
          )}
          {activeTab === 'tasks' && (
            <>
              <KPIBadge icon={<FiCheckCircle />} label="Pending" value={formatNumber(pendingTasks)} color="orange" />
              <KPIBadge icon={<FiTrendingUp />} label="Completed" value={formatNumber(totalTasks - pendingTasks)} color="green" />
              <KPIBadge icon={<FiFileText />} label="Total Assigned" value={formatNumber(totalTasks)} color="blue" />
              <KPIBadge icon={<FiAward />} label="Completion Rate" value={`${Math.round(((totalTasks - pendingTasks) / (totalTasks || 1)) * 100)}%`} color="purple" />
            </>
          )}
          {activeTab === 'leaves' && (
            <>
              <KPIBadge icon={<FiCalendar />} label="Annual" value={formatNumber(annualLeave)} color="blue" />
              <KPIBadge icon={<FiCalendar />} label="Casual" value={formatNumber(casualLeave)} color="green" />
              <KPIBadge icon={<FiCalendar />} label="Sick" value={formatNumber(sickLeave)} color="orange" />
              <KPIBadge icon={<FiBriefcase />} label="Total Remaining" value={formatNumber(annualLeave + casualLeave + sickLeave)} color="purple" />
            </>
          )}
          {activeTab === 'payroll' && (
            <>
              <KPIBadge icon={<FiTrendingUp />} label="Last Net Pay" value={formatCurrency(salarySlip?.netSalary || 0)} color="green" />
              <KPIBadge icon={<FiCalendar />} label="Latest slip period" value={salarySlip?.year && salarySlip?.month ? new Date(salarySlip.year, salarySlip.month - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }) : 'N/A'} color="blue" />
              <KPIBadge icon={<FiFileText />} label="Deductions" value={formatCurrency(typeof salarySlip?.deductions === 'object' ? (salarySlip?.deductions?.totalDeductions ?? salarySlip?.deductions?.total ?? 0) : (salarySlip?.deductions || 0))} color="orange" />
              <KPIBadge icon={<FiClock />} label="Slips Available" value={formatNumber(displaySlips.length)} color="purple" />
            </>
          )}
          {activeTab === 'sales' && (
            <>
              <KPIBadge icon={<FiTrendingUp />} label="Pipeline" value="View Leads" color="blue" onClick={() => navigate('/sales/leads')} />
              <KPIBadge icon={<FiTrendingUp />} label="Deals" value="View All" color="green" onClick={() => navigate('/sales/deals')} />
              <KPIBadge icon={<FiBriefcase />} label="Clients" value="Portfolio" color="purple" onClick={() => navigate('/sales/clients')} />
              <KPIBadge icon={<FiActivity />} label="Target" value="Active" color="orange" />
            </>
          )}
          {activeTab === 'marketing' && (
            <>
              <KPIBadge icon={<FiActivity />} label="Campaigns" value="Active" color="pink" onClick={() => navigate('/marketing/campaigns')} />
              <KPIBadge icon={<FiActivity />} label="Performance" value="Analytics" color="purple" onClick={() => navigate('/marketing')} />
            </>
          )}
        </div>

        {/* Content Area */}
        <main className="ep-content-area">
          {activeTab === 'summary' && (
            <div className="ep-grid-2">
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Attendance Trend</div></div>
                <div className="ep-card-body" style={{ height: '350px' }}>
                  {attendance?.trend?.length > 0 ? (
                    <RevenueBarChart data={attendance.trend} name1="Hours" name2="Deficit" dataKey1="present" dataKey2="absent" xKey="day" />
                  ) : (
                    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#6b7280', gap: '12px' }}>
                      <span>No check-in hours logged this month yet.</span>
                      {!hasCheckedInToday && (
                        <button className="btn-primary-sm" onClick={handleQuickAttendanceToggle} disabled={attendanceBusy}>
                          <FiLogIn /> Check In Now
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Performance Snapshot</div></div>
                <div className="ep-card-body">
                  <div className="performance-summary" style={{ padding: '20px' }}>
                    <div style={{ fontSize: '14px', color: '#6b7280', marginBottom: '8px' }}>Overall Rating</div>
                    <div style={{ fontSize: '32px', fontWeight: 800, color: '#6366f1' }}>
                      {performance?.overallRating ? `${performance.overallRating}/5.0` : 'Not Rated'}
                    </div>
                    <div style={{ marginTop: '24px', display: 'flex', gap: '40px' }}>
                      <div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>Current Cycle</div>
                        <div style={{ fontWeight: 600 }}>{performance?.cycle || 'No Active Cycle'}</div>
                      </div>
                      <div>
                        <div style={{ fontSize: '12px', color: '#6b7280' }}>Status</div>
                        <span className="ep-status-badge status-active neon">{performance?.status || 'Pending'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="ep-card infinity-glass">
              <div className="ep-card-header"><div className="ep-card-title">Monthly Attendance Breakdown</div></div>
              <div className="ep-card-body" style={{ padding: 0 }}>
                <table className="ep-table">
                  <thead><tr><th>Date</th><th>Status</th><th>Hours</th><th>Comments</th></tr></thead>
                  <tbody>
                    {attendance?.history?.length > 0 ? attendance.history.slice(0, 10).map((h, i) => (
                      <tr key={h._id || i}>
                        <td style={{ fontWeight: 600 }}>{formatDate(h.date)}</td>
                        <td><span className={`ep-status-badge status-${['present', 'wfh', 'late'].includes(h.status) ? 'active' : 'inactive'} neon`}>{h.status}</span></td>
                        <td>{h.hoursWorked}h</td>
                        <td>{h.comments || '---'}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan="4" style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>No attendance records this month yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'tasks' && (
            <div className="ep-grid-2">
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Priority Tasks</div></div>
                <div className="ep-card-body" style={{ padding: 0 }}>
                  <table className="ep-table">
                    <thead><tr><th>Task</th><th>Due Date</th><th>Priority</th></tr></thead>
                    <tbody>
                      {tasks?.list?.length > 0 ? tasks.list.slice(0, 8).map(t => (
                        <tr key={t._id}>
                          <td style={{ fontWeight: 600 }}>{t.title}</td>
                          <td>{t.dueDate ? formatDate(t.dueDate) : '---'}</td>
                          <td><span className={`ep-status-badge status-${t.priority === 'urgent' ? 'inactive' : 'active'} neon`}>{t.priority}</span></td>
                        </tr>
                      )) : (
                        <tr><td colSpan="3" style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>No tasks assigned to you yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Task Analytics</div></div>
                <div className="ep-card-body" style={{ height: '350px' }}>
                  {tasks?.trend?.length > 0 ? (
                    <RevenueBarChart data={tasks.trend} name1="Completed" name2="Pending" dataKey1="completed" dataKey2="pending" xKey="month" />
                  ) : (
                    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                      No task analytics available yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'leaves' && (
            <div className="ep-grid-2">
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Leave History</div></div>
                <div className="ep-card-body" style={{ padding: 0 }}>
                  <table className="ep-table">
                    <thead><tr><th>Dates</th><th>Type</th><th>Status</th></tr></thead>
                    <tbody>
                      {recentLeaves?.length > 0 ? recentLeaves.slice(0, 8).map(l => (
                        <tr key={l._id}>
                          <td style={{ fontWeight: 600 }}>{formatDate(l.startDate)} - {formatDate(l.endDate)}</td>
                          <td>{l.type}</td>
                          <td><span className={`ep-status-badge status-${l.status === 'approved' ? 'active' : 'inactive'} neon`}>{l.status}</span></td>
                        </tr>
                      )) : (
                        <tr><td colSpan="3" style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>No leave requests submitted yet.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Leave Utilization</div></div>
                <div className="ep-card-body" style={{ height: '350px' }}>
                  {leaveUsageTrend?.length > 0 ? (
                    <SatisfactionAreaChart data={leaveUsageTrend} name1="Used" name2="Balance" dataKey1="used" dataKey2="remaining" xKey="month" />
                  ) : (
                    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#6b7280' }}>
                      No leave usage trend available yet.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'payroll' && (
            <div className="ep-card infinity-glass">
              <div className="ep-card-header"><div className="ep-card-title">Recent Salary Slips</div></div>
              <div className="ep-card-body" style={{ padding: 0 }}>
                <table className="ep-table">
                  <thead><tr><th>Month</th><th>Gross Salary</th><th>Deductions</th><th>Net Pay</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {displaySlips.length > 0 ? displaySlips.map((slip, idx) => {
                      const monthLabel = slip.year && slip.month
                        ? new Date(slip.year, slip.month - 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
                        : 'N/A';
                      const deductionsAmount = typeof slip.deductions === 'object'
                        ? (slip.deductions?.totalDeductions ?? slip.deductions?.total ?? 0)
                        : (slip.deductions || 0);
                      return (
                        <tr key={slip._id || idx}>
                          <td style={{ fontWeight: 600 }}>{monthLabel}</td>
                          <td>{formatCurrency(slip.grossSalary || 0)}</td>
                          <td>{formatCurrency(deductionsAmount)}</td>
                          <td style={{ fontWeight: 700, color: '#10b981' }}>{formatCurrency(slip.netSalary || 0)}</td>
                          <td>{slip.status || 'Unknown'}</td>
                          <td>
                            <button className="btn-primary-sm" onClick={() => navigate('/employees/salary-slips')}>
                              View Slips
                            </button>
                          </td>
                        </tr>
                      );
                    }) : (
                      <tr>
                        <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>
                          No salary slips generated yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'sales' && (
            <div className="ep-card infinity-glass">
              <div className="ep-card-header"><div className="ep-card-title">Sales Overview</div></div>
              <div className="ep-card-body" style={{ padding: '40px', textAlign: 'center' }}>
                <FiTrendingUp size={48} color="var(--primary)" style={{ marginBottom: '16px' }} />
                <h3>Sales Workspace</h3>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Access your leads, deals, and client portfolio directly.</p>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                  <button className="btn-primary" onClick={() => navigate('/sales/leads')}>My Leads</button>
                  <button className="btn-outline" onClick={() => navigate('/sales/deals')}>My Deals</button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'marketing' && (
            <div className="ep-card infinity-glass">
              <div className="ep-card-header"><div className="ep-card-title">Marketing Hub</div></div>
              <div className="ep-card-body" style={{ padding: '40px', textAlign: 'center' }}>
                <FiActivity size={48} color="#ec4899" style={{ marginBottom: '16px' }} />
                <h3>Marketing Campaigns</h3>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Monitor campaign reach and engagement metrics.</p>
                <button className="btn-primary" onClick={() => navigate('/marketing/campaigns')}>View Campaigns</button>
              </div>
            </div>
          )}
        </main>

        {/* Quick Actions Sidebar Overlay */}
        <div className={`quick-actions-overlay ${quickActionsOpen ? 'overlay-open' : ''}`} onClick={closeQuickActions} />
        {quickActionsOpen && (
          <aside className="dashboard-quick-actions-sidebar quick-actions-open">
            <EmployeeQuickActions />
          </aside>
        )}
      </div>
    </div>
  );
};

export default EmployeeDashboard;
