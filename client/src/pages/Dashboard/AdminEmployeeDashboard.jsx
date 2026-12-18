import { useCallback, useState, useEffect } from 'react';

import { employeeService } from '../../services/employeeService';
import { useQuickActions } from '../../context/QuickActionsContext';
import {
  FiUsers,
  FiUserCheck,
  FiUserPlus,
  FiCalendar,
  FiClock,
  FiCheckCircle,
  FiAlertCircle,
  FiTrendingUp,
  FiBriefcase,
  FiDollarSign,
  FiFileText,
  FiX,
  FiMenu,
  FiZap,
  FiActivity,
  FiShield,
  FiGrid,
} from 'react-icons/fi';
import Loader from '../../components/common/Loader';
import {  formatNumber } from '../../utils/format';
import QuickActions from '../../components/dashboard/QuickActions';
import KPIBadge from '../../components/dashboard/KPIBadge';
import NotificationsPanel from '../../components/dashboard/NotificationsPanel';
import ActivityLogTable from '../../components/dashboard/ActivityLogTable';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { notificationService } from '../../services/notificationService';
import SatisfactionAreaChart from '../../components/dashboard/Charts/SatisfactionAreaChart';
import '../../styles/dashboard/superadmin-dashboard-new.css';
import '../../styles/infinity-edition.css';

const AdminEmployeeDashboard = () => {

  const { isOpen: quickActionsOpen, toggleQuickActions, closeQuickActions } = useQuickActions();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('summary');
  const [activityPage, setActivityPage] = useState(1);

  // Data states
  const [statistics, setStatistics] = useState(null);
  const [error, setError] = useState(false);
  const [notifications, setNotifications] = useState(null);
  const [activityLog, setActivityLog] = useState(null);

  const fetchAllData = useCallback(async () => {
    try {
      setLoading(true);

      setError(false);
      const [stats, inbox] = await Promise.all([
        employeeService.getEmployeeStatistics(),
        notificationService.getNotifications({ limit: 10 }).catch(() => null),
      ]);
      if (!stats.data?.success) throw new Error('Statistics unavailable');
      setStatistics(stats.data.data);
      const items = inbox?.data?.data;
      setNotifications(Array.isArray(items) ? { notifications: items } : items);
    } catch (error) {
      setError(true);
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllData();
  }, [fetchAllData]);

  const fetchActivityLog = useCallback(async () => {
    try {
      // Using employee activity logs
      const res = await employeeService.getActivityLogs(null, { page: activityPage, limit: 10 }).catch(() => ({ data: { success: false } }));
      if (res.data?.success) {
        setActivityLog({
          logs: res.data.data?.logs || [],
          pagination: res.data.data?.pagination,
        });
      }
    } catch (error) {
      console.error('Error fetching activity log:', error);
    }
  }, [activityPage]);

  useEffect(() => {
    fetchActivityLog();
  }, [activityPage, fetchActivityLog]);

  if (loading) return <Loader />;
  if (error || !statistics) return (
    <div className="workspace-empty" role="alert">
      <p>Employee statistics could not be loaded.</p>
      <button className="btn btn-primary" onClick={fetchAllData}>Retry</button>
    </div>
  );

  // Calculate KPI data from statistics
  const totalEmployees = statistics?.overview?.total || 0;
  const activeEmployees = statistics?.overview?.active || 0;
  const newHires = statistics?.overview?.newHires || 0;
  const pendingLeaves = statistics.overview?.pendingRequests ?? 0;
  const attendance = statistics.attendance;
  const attendanceTrendData = (attendance?.daily || []).map(day => ({
    ...day, label: day._id.slice(5),
  }));

  const countChart = (data, key, name) => !data?.length ? <p>No records available.</p> : (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid vertical={false} stroke="var(--ws-rule)" />
        <XAxis dataKey={key} tick={{ fontSize: 11 }} />
        <YAxis allowDecimals={false} width={40} />
        <Tooltip />
        <Bar dataKey="count" name={name} fill="var(--primary-color)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );

  // Department Analytics table
  const departmentAnalyticsData = statistics?.byDepartment?.slice(0, 5).map((dept, index) => ({
    id: index + 1,
    name: dept.department || 'N/A',
    popularity: Math.round((dept.count / totalEmployees) * 100) || 0,
    sales: dept.count || 0,
    color: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'][index] || '#3B82F6',
  })) || [];

  // Top Employees (by department or status)

  return (
    <div className="superadmin-dashboard-new">
      <div className="page-content">
        {/* Compact Header Section */}
        <header className="ep-header">
          <div className="ep-identity">
            <div className="ep-avatar-placeholder"><FiBriefcase /></div>
            <div className="ep-info-row">
              <div className="ep-name-row">
                <h1 className="ep-name">Admin Dashboard</h1>
                <span className="ep-status-badge status-active">System Administration</span>
              </div>
              <div className="ep-meta-row">
                <div className="ep-meta-item"><FiActivity /> Active Ratio: {Math.round((activeEmployees / (totalEmployees || 1)) * 100)}%</div>
                <div className="ep-meta-item"><FiUsers /> Total Staff: {totalEmployees}</div>
                <div className="ep-meta-item"><FiShield /> Admin Privacy On</div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="btn-outline-sm" onClick={() => { fetchAllData(); fetchActivityLog(); }}><FiActivity /> Refresh Data</button>
            <button className="btn-primary-sm" onClick={toggleQuickActions}><FiZap /> Admin Actions</button>
          </div>
        </header>

        {/* Tab Navigation */}
        <nav className="ep-tabs-container">
          <div className="ep-tabs-list">
            {[
              { id: 'summary', label: 'Summary' },
              { id: 'workforce', label: 'Workforce' },
              { id: 'attendance', label: 'Attendance' },
              { id: 'system', label: 'Logs & Alerts' },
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
              <KPIBadge icon={<FiUsers />} label="Total Employees" value={formatNumber(totalEmployees)} color="blue" />
              <KPIBadge icon={<FiUserCheck />} label="Active" value={formatNumber(activeEmployees)} color="green" />
              <KPIBadge icon={<FiUserPlus />} label="New Hires" value={formatNumber(newHires)} color="yellow" />
              <KPIBadge icon={<FiCalendar />} label="Pending Leaves" value={formatNumber(pendingLeaves)} color="purple" />
            </>
          )}
          {activeTab === 'workforce' && (
            <>
              <KPIBadge icon={<FiGrid />} label="Departments" value={formatNumber(statistics?.byDepartment?.length || 0)} color="indigo" />
              <KPIBadge icon={<FiTrendingUp />} label="Average tenure (months)" value={statistics.overview.averageTenureMonths} color="green" />
              <KPIBadge icon={<FiFileText />} label="Open Requests" value={pendingLeaves} color="orange" />
              <KPIBadge icon={<FiActivity />} label="Inactive" value={statistics.overview.inactive} color="blue" />
            </>
          )}
          {activeTab === 'attendance' && (
            <>
              <KPIBadge icon={<FiClock />} label="Today Present" value={`${attendance?.today?.present || 0} / ${attendance?.today?.total || 0}`} color="green" />
              <KPIBadge icon={<FiZap />} label="Live Check-ins" value={formatNumber(attendance?.today?.open || 0)} color="yellow" />
              <KPIBadge icon={<FiAlertCircle />} label="Late today" value={attendance?.today?.late ?? 0} color="red" />
              <KPIBadge icon={<FiCheckCircle />} label="Avg. Rate" value={`${statistics?.attendance?.averageRate || 0}%`} color="blue" />
            </>
          )}
        </div>

        {/* Content Area */}
        <main className="ep-content-area">
          {activeTab === 'summary' && (
            <div className="ep-grid-2">
              <div className="ep-card infinity-glass">
                <div className="ep-card-header"><div className="ep-card-title">Hires by month</div></div>
                <div className="chart-body" style={{ height: '350px' }}>
                  {countChart(statistics.byMonth, 'month', 'Hires')}
                </div>
              </div>
              <div className="ep-card infinity-glass">
                <div className="ep-card-header"><div className="ep-card-title">Employment types</div></div>
                <div className="chart-body" style={{ height: '350px' }}>
                  {countChart(statistics.byEmploymentType, 'type', 'Employees')}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'workforce' && (
            <div className="ep-grid-2">
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Department Distribution</div></div>
                <div className="chart-body" style={{ height: '350px' }}>
                  {countChart(statistics.byDepartment, 'department', 'Employees')}
                </div>
              </div>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Department Breakdown</div></div>
                <div className="ep-card-body" style={{ padding: 0 }}>
                  <table className="ep-table">
                    <thead><tr><th>Department</th><th>Share</th><th>Employees</th></tr></thead>
                    <tbody>
                      {departmentAnalyticsData.map((dept, i) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 600 }}>{dept.name}</td>
                          <td>
                            <div className="progress-bar-container">
                              <div className="progress-bar" style={{ width: `${dept.popularity}%`, background: dept.color }} />
                              <span className="progress-text">{dept.popularity}%</span>
                            </div>
                          </td>
                          <td>{dept.sales}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'attendance' && (
            <div className="ep-card infinity-glass">
              <div className="ep-card-header"><div className="ep-card-title">Attendance records ? Last 14 days</div></div>
              <div className="chart-body" style={{ height: '400px' }}>
                {attendanceTrendData.length ? <SatisfactionAreaChart data={attendanceTrendData} xKey="label" dataKey1="present" dataKey2="absent" name1="Present" name2="Absent" /> : <p>No attendance records for this period.</p>}
              </div>
            </div>
          )}

          {activeTab === 'system' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">Recent Activity Log</div></div>
                <div className="ep-card-body">
                  <ActivityLogTable
                    logs={activityLog?.logs || []}
                    pagination={activityLog?.pagination}
                    onPageChange={(page) => setActivityPage(page)}
                  />
                </div>
              </div>
              <div className="ep-card">
                <div className="ep-card-header"><div className="ep-card-title">System Notifications</div></div>
                <div className="ep-card-body">
                  <NotificationsPanel
                    notifications={notifications?.notifications || []}
                    systemAlerts={notifications?.systemAlerts}
                  />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Quick Actions Sidebar */}
      {quickActionsOpen && (
        <>
          <div className="dashboard-quick-actions-sidebar quick-actions-open">
            <QuickActions />
          </div>
          <div className="quick-actions-overlay overlay-open" onClick={closeQuickActions} />
        </>
      )}
    </div>
  );
};

export default AdminEmployeeDashboard;

