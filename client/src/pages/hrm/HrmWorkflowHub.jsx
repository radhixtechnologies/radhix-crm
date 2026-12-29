import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  FiArrowRight,
  FiBarChart2,
  FiBriefcase,
  FiCalendar,
  FiCheckCircle,
  FiClock,
  FiCompass,
  FiDollarSign,
  FiFileText,
  FiLayers,
  FiLogOut,
  FiMapPin,
  FiShield,
  FiTrendingUp,
  FiUserCheck,
  FiUserPlus,
  FiUsers,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { employeeService } from '../../services/employeeService';
import { hrmService } from '../../services/hrmService';
import HrmWorkflowStepper from '../../components/hrm/HrmWorkflowStepper';
import '../../styles/pro-suite.css';

const ADMIN_CONTROLS = [
  {
    num: 1,
    title: 'Employees & Logins',
    desc: 'Add/invite employees, assign departments, designations, and reset accounts cleanly from one place.',
    path: '/hrm/directory',
    cta: 'Open Employees',
    icon: FiUsers,
  },
  {
    num: 2,
    title: 'Module & Employee Permissions',
    desc: 'Control exact role access + 24 sub-functions + per-employee Allow/Deny overrides without guesswork.',
    path: '/settings/role-permissions',
    cta: 'Role Permissions',
    icon: FiShield,
  },
  {
    num: 3,
    title: 'Branches & Org Chart',
    desc: 'Manage office branches, reporting lines, and team hierarchy across departments visually.',
    path: '/hrm/org-chart',
    cta: 'Open Org Chart',
    icon: FiMapPin,
  },
  {
    num: 4,
    title: 'Statutory, Shifts & Loans',
    desc: 'Configure PF/ESI, employee loans, shifts, and compliance exports in one screen.',
    path: '/hrm/statutory-loans',
    cta: 'PF/ESI & Shifts',
    icon: FiFileText,
  },
  {
    num: 5,
    title: 'Policies & Geo-Fence QR',
    desc: 'Publish company policies, track acknowledgments, and control geo-fence check-in + asset QR tags.',
    path: '/hrm/policies',
    cta: 'Policies Hub',
    icon: FiCheckCircle,
  },
  {
    num: 6,
    title: 'Analytics, Reports & Audit',
    desc: 'Check headcount trends, attendance health, leave reports, and complete admin audit logs.',
    path: '/hrm/analytics',
    cta: 'HRM Analytics',
    icon: FiBarChart2,
  },
];

export default function HrmWorkflowHub() {
  const { isSuperAdmin, isAdmin, roleSlug, hasModuleAccess } = useAuth();
  const isAdminUser = isSuperAdmin || isAdmin || roleSlug === 'admin' || roleSlug === 'hrm_admin';
  const canFinance = hasModuleAccess ? hasModuleAccess('finance') : true;
  const payrollPath = canFinance ? '/finance/payroll' : '/hrm/statutory-loans';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab =
    searchParams.get('tab') === 'admin' && isAdminUser
      ? 'admin'
      : searchParams.get('tab') === 'routine'
        ? 'routine'
        : 'flow';
  const [tab, setTab] = useState(initialTab);

  const [counts, setCounts] = useState({
    jobs: null,
    employees: null,
    pendingLeaves: null,
    exits: null,
  });

  useEffect(() => {
    const loadCounts = async () => {
      try {
        const [jobsRes, empRes, leavesRes, exitRes] = await Promise.allSettled([
          hrmService.getJobPostings(),
          employeeService.getEmployees({ limit: 1 }),
          employeeService.getLeaves({ status: 'pending' }),
          hrmService.getExitRequests(),
        ]);

        const leavesArr = leavesRes.status === 'fulfilled' ? (leavesRes.value?.data?.data || []) : null;
        const exitsArr = exitRes.status === 'fulfilled' ? (exitRes.value?.data?.data || []) : null;

        setCounts({
          jobs: jobsRes.status === 'fulfilled' ? (jobsRes.value?.data?.data?.length ?? null) : null,
          employees: empRes.status === 'fulfilled' ? (empRes.value?.data?.total ?? empRes.value?.data?.pagination?.total ?? empRes.value?.data?.data?.length ?? null) : null,
          pendingLeaves: Array.isArray(leavesArr) ? leavesArr.filter((l) => l.status === 'pending').length : null,
          exits: Array.isArray(exitsArr) ? exitsArr.length : null,
        });
      } catch {
        // non-blocking live counters
      }
    };
    loadCounts();
  }, []);

  const switchTab = (next) => {
    setTab(next);
    setSearchParams(next === 'flow' ? {} : { tab: next });
  };

  const flowCards = [
    {
      num: 1,
      title: 'Hiring',
      icon: FiBriefcase,
      badge: counts.jobs != null ? `${counts.jobs} jobs` : 'Open Roles',
      trigger: 'Nayi vacancy khule to job posting banao aur applications ek hi queue me track karo.',
      action: 'Candidate shortlist → interview schedule → Offer letter bhejo → hire hone par Onboarding me shift karo.',
      path: '/hrm/recruitment/jobs',
      secondaryPath: '/hrm/recruitment/jobs/new',
      secondaryLabel: '+ Post Job',
    },
    {
      num: 2,
      title: 'Onboarding',
      icon: FiUserPlus,
      badge: 'New Hires',
      trigger: 'Selected candidate ya newly added employee ko yahan checklist & joining tasks assign hote hain.',
      action: 'Documents, assets aur intro tasks tick karo → complete hone par Employee directory active rakho.',
      path: '/hrm/onboarding',
      secondaryPath: '/employees/assets',
      secondaryLabel: 'Assets',
    },
    {
      num: 3,
      title: 'Employees',
      icon: FiUsers,
      badge: counts.employees != null ? `${counts.employees} team` : 'Master Data',
      trigger: 'Saare active employees, logins, department, designation & role ek hi table/grid me.',
      action: 'Direct invite bhejo, profile/salary check karo, password reset ya Org Chart ek click me kholo.',
      path: '/hrm/directory',
      secondaryPath: '/hrm/org-chart',
      secondaryLabel: 'Org Chart',
    },
    {
      num: 4,
      title: 'Attendance',
      icon: FiClock,
      badge: 'Auto 11:59 PM',
      trigger: 'Employees roz check-in/out karte hain; bhool jane par raat 11:59 PM IST par auto-checkout hota hai.',
      action: 'Today / 7 days / Month filter se check karo aur miss punches ko Regularisations me approve karo.',
      path: '/hrm/attendance',
      secondaryPath: '/hrm/attendance/regularizations',
      secondaryLabel: 'Regularisations',
    },
    {
      num: 5,
      title: 'Leaves',
      icon: FiCalendar,
      badge: counts.pendingLeaves != null ? `${counts.pendingLeaves} pending` : 'Approvals',
      trigger: 'My Workspace se submit ki gayi sabhi leave requests seedha yahan pending list me aati hain.',
      action: 'Bulk approve/reject karo — leave balance aur monthly payroll calculation automatically update honge.',
      path: '/hrm/leaves',
      secondaryPath: '/hrm/policies',
      secondaryLabel: 'Leave Policies',
    },
    {
      num: 6,
      title: 'Performance',
      icon: FiTrendingUp,
      badge: 'Goals & Skills',
      trigger: 'Quarterly/annual goals, self-reviews aur manager appraisals yahan track hote hain.',
      action: 'Skill gaps dekh kar Training ya LMS course assign karo aur promotion/appraisal decisions lo.',
      path: '/hrm/performance',
      secondaryPath: '/hrm/training',
      secondaryLabel: 'Training & LMS',
    },
    {
      num: 7,
      title: 'Payroll',
      icon: FiDollarSign,
      badge: 'One-Click Link',
      trigger: 'Attendance + approved leaves + salary structure se monthly payroll calculate hota hai.',
      action: 'Ab Finance me ghoomne ki zaroorat nahi — yahin se salary slips, PF/ESI aur loans manage karo.',
      path: payrollPath,
      secondaryPath: '/hrm/statutory-loans',
      secondaryLabel: 'PF/ESI & Loans',
    },
    {
      num: 8,
      title: 'Exit',
      icon: FiLogOut,
      badge: counts.exits != null ? `${counts.exits} requests` : 'Offboarding',
      trigger: 'Employee resignation submit kare ya Admin exit initiate kare to record yahan banta hai.',
      action: 'Notice period, handover, asset return aur final clearance close karke employee status update karo.',
      path: '/hrm/exit',
      secondaryPath: '/hrm/reports',
      secondaryLabel: 'HRM Reports',
    },
  ];

  return (
    <div className="pro-page">
      <HrmWorkflowStepper active="employees" />

      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">
            <FiCompass /> HRM Flow Guide &amp; Control Map
          </h1>
          <p className="pro-hero-sub">
            Sales CRM jaisa hi simple 1-way flow: Hiring → Onboarding → Employees → Attendance → Leaves → Performance → Payroll → Exit.
          </p>
        </div>
        <div className="pro-hero-actions">
          <Link to="/hrm/directory" className="pro-btn pro-btn-primary">
            <FiUserCheck /> Open Employees
          </Link>
          <Link to="/sales/workflow" className="pro-btn pro-btn-ghost">
            Sales CRM Flow <FiArrowRight />
          </Link>
        </div>
      </div>

      <div className="pro-tabs" style={{ marginBottom: 18 }}>
        <button type="button" className={`pro-tab ${tab === 'flow' ? 'active' : ''}`} onClick={() => switchTab('flow')}>
          <FiLayers /> End-to-End HRM Flow
        </button>
        <button type="button" className={`pro-tab ${tab === 'routine' ? 'active' : ''}`} onClick={() => switchTab('routine')}>
          <FiCheckCircle /> Daily HR Routine
        </button>
        {isAdminUser && (
          <button type="button" className={`pro-tab ${tab === 'admin' ? 'active' : ''}`} onClick={() => switchTab('admin')}>
            <FiShield /> Super Admin Control Map
          </button>
        )}
      </div>

      {tab === 'flow' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {flowCards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.num} className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                    <span
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: 10,
                        background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                        color: '#fff',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: 13,
                      }}
                    >
                      {card.num}
                    </span>
                    <h3 style={{ margin: 0, fontSize: 16.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon size={16} color="#4f46e5" /> {card.title}
                    </h3>
                  </div>
                  <span className="pro-badge pro-badge-primary">{card.badge}</span>
                </div>

                <div style={{ fontSize: 12.5, color: 'var(--text-secondary, #475569)', lineHeight: 1.5 }}>
                  <strong>Kaise aata hai:</strong> {card.trigger}
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: 'var(--text-primary, #1e293b)',
                    lineHeight: 1.5,
                    padding: '8px 10px',
                    borderRadius: 9,
                    background: 'var(--bg-subtle, #f8fafc)',
                    border: '1px solid var(--border, #e2e8f0)',
                    flex: 1,
                  }}
                >
                  <strong>Aage kaise bhejein:</strong> {card.action}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                  <Link to={card.path} className="pro-btn pro-btn-primary pro-btn-sm">
                    Open {card.title} <FiArrowRight />
                  </Link>
                  <Link to={card.secondaryPath} className="pro-btn pro-btn-ghost pro-btn-sm">
                    {card.secondaryLabel}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'routine' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-warning" style={{ alignSelf: 'flex-start' }}>MORNING · 10:00 AM</span>
            <h3 style={{ margin: 0 }}>Attendance &amp; Leave Approvals</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/hrm/attendance">Attendance</Link> me aaj ka check-in status dekho.</li>
              <li><Link to="/hrm/attendance/regularizations">Regularisations</Link> me pending fix requests approve karo.</li>
              <li><Link to="/hrm/leaves">Leaves</Link> queue clear karke team availability confirm karo.</li>
            </ul>
          </div>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-primary" style={{ alignSelf: 'flex-start' }}>AFTERNOON · 12:00 – 5:00 PM</span>
            <h3 style={{ margin: 0 }}>Hiring, Onboarding &amp; Team Ops</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/hrm/recruitment/jobs">Hiring</Link> me interviews &amp; offers move karo.</li>
              <li><Link to="/hrm/onboarding">Onboarding</Link> me new hires ke documents/tasks verify karo.</li>
              <li><Link to="/hrm/directory">Employees</Link> se department, roles ya invites update karo.</li>
            </ul>
          </div>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-success" style={{ alignSelf: 'flex-start' }}>MONTH-END / EVENING</span>
            <h3 style={{ margin: 0 }}>Performance, Payroll &amp; Exits</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/hrm/performance">Performance</Link> aur Training progress review karo.</li>
              <li><Link to={payrollPath}>Payroll</Link> &amp; PF/ESI generate karke slips bhejo.</li>
              <li><Link to="/hrm/exit">Exit</Link> clearances &amp; asset returns close karo.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'admin' && isAdminUser && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
          {ADMIN_CONTROLS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.num} className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: 'var(--info-light, #eef2ff)',
                      color: 'var(--info-text, #4338ca)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted, #64748b)' }}>ADMIN CONTROL #{step.num}</div>
                    <h3 style={{ margin: 0, fontSize: 15.5 }}>{step.title}</h3>
                  </div>
                </div>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary, #475569)', lineHeight: 1.55, flex: 1 }}>
                  {step.desc}
                </p>
                <div>
                  <Link to={step.path} className="pro-btn pro-btn-primary pro-btn-sm">
                    {step.cta} <FiArrowRight />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
