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
  FiCpu,
  FiDollarSign,
  FiFileText,
  FiLayers,
  FiMapPin,
  FiPhoneCall,
  FiSettings,
  FiShield,
  FiTrendingUp,
  FiUsers,
  FiZap,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import { salesService } from '../../services/salesService';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import '../../styles/pro-suite.css';

const ADMIN_STEPS = [
  {
    num: 1,
    title: 'Plans, Quotas & Industry Suites',
    desc: 'Enable/disable vertical suites (Real Estate, Institute, etc.) per workspace & extend expiry dates cleanly.',
    path: '/subscription',
    cta: 'Open Plans & Quotas',
    icon: FiLayers,
  },
  {
    num: 2,
    title: 'Users, Roles & Permissions',
    desc: 'Invite team members, assign Sales / HRM / Finance roles, and restrict sensitive modules or exports.',
    path: '/settings/role-permissions',
    cta: 'Role Permissions',
    icon: FiShield,
  },
  {
    num: 3,
    title: 'Branches & Team Structure',
    desc: 'Create multiple office branches, assign managers, and review reporting hierarchy in Org Chart.',
    path: '/branches',
    cta: 'Branch Hub',
    icon: FiMapPin,
  },
  {
    num: 4,
    title: 'Lead Portals & Auto-Routing',
    desc: 'Connect Meta Ads, IndiaMART, Justdial & Web Forms with Round-Robin auto-assignment to active reps.',
    path: '/sales/routing',
    cta: 'Routing & Portals',
    icon: FiZap,
  },
  {
    num: 5,
    title: 'Automations, Approvals & Targets',
    desc: 'Set follow-up reminders, discount approval rules, monthly sales targets, and morning briefings.',
    path: '/automation/workflows',
    cta: 'Workflow Rules',
    icon: FiSettings,
  },
  {
    num: 6,
    title: 'Cashflow, Audit & Ops Health',
    desc: 'Track SaaS revenue, cron job health, webhooks, DPDP backups, and full user action audit trail.',
    path: '/super-admin/ops-health',
    cta: 'Ops Health Center',
    icon: FiBarChart2,
  },
];

export default function SalesWorkflowHub() {
  const { isSuperAdmin, isAdmin, roleSlug } = useAuth();
  const isAdminUser = isSuperAdmin || isAdmin || roleSlug === 'admin';
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'admin' && isAdminUser ? 'admin' : searchParams.get('tab') === 'routine' ? 'routine' : 'flow';
  const [tab, setTab] = useState(initialTab);

  const [counts, setCounts] = useState({
    leads: null,
    followupsTotal: null,
    followupsOverdue: null,
    followupsToday: null,
    deals: null,
    clients: null,
  });

  useEffect(() => {
    const loadCounts = async () => {
      try {
        const [leadsRes, fuRes, dealsRes, clientsRes] = await Promise.allSettled([
          salesService.getLeads({ limit: 1 }),
          salesService.getFollowUpsSummary({}),
          salesService.getDeals({ limit: 1 }),
          salesService.getClients({ limit: 1 }),
        ]);

        setCounts({
          leads: leadsRes.status === 'fulfilled' ? (leadsRes.value?.data?.total ?? leadsRes.value?.data?.data?.length ?? null) : null,
          followupsTotal: fuRes.status === 'fulfilled' ? (fuRes.value?.data?.data?.total ?? null) : null,
          followupsOverdue: fuRes.status === 'fulfilled' ? (fuRes.value?.data?.data?.overdue ?? null) : null,
          followupsToday: fuRes.status === 'fulfilled' ? (fuRes.value?.data?.data?.dueToday ?? null) : null,
          deals: dealsRes.status === 'fulfilled' ? (dealsRes.value?.data?.total ?? dealsRes.value?.data?.data?.length ?? null) : null,
          clients: clientsRes.status === 'fulfilled' ? (clientsRes.value?.data?.total ?? clientsRes.value?.data?.data?.length ?? null) : null,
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
      title: 'Leads',
      icon: FiUsers,
      badge: counts.leads != null ? `${counts.leads} leads` : 'Entry Point',
      trigger: 'Manual entry, Excel import, Meta Ads, IndiaMART, Justdial, Web Form ya Freelancer referral.',
      action: 'Slide/Remark drawer kholo → call note + Next Follow-up Date & Time save karo → lead Step 2 me jayegi.',
      path: '/sales/leads',
      secondaryPath: '/sales/leads/new',
      secondaryLabel: '+ New Lead',
    },
    {
      num: 2,
      title: 'Follow-ups',
      icon: FiClock,
      badge: counts.followupsOverdue != null ? `${counts.followupsOverdue} overdue · ${counts.followupsToday ?? 0} today` : 'Action Queue',
      trigger: 'Har lead jiska Next Follow-up Date/Time set hua ho, wo yahan Overdue / Today / Tomorrow filter me dikhegi.',
      action: 'Power Dialer ya Call se baat karo → Voice Note/Remark log karo → interested lead par "Convert" dabao.',
      path: '/sales/followups',
      secondaryPath: '/sales/power-dialer',
      secondaryLabel: 'Power Dialer',
    },
    {
      num: 3,
      title: 'Pipeline',
      icon: FiBarChart2,
      badge: counts.deals != null ? `${counts.deals} deals` : 'Kanban View',
      trigger: 'Lead convert hote hi Deal ban kar Pipeline board me aa jati hai.',
      action: 'Stage drag/change karo: New Deal → Proposal → Quotation → Negotiation → Closed-Won.',
      path: '/sales/pipeline',
      secondaryPath: '/sales/proposals',
      secondaryLabel: 'Quotations & Docs',
    },
    {
      num: 4,
      title: 'Deals',
      icon: FiDollarSign,
      badge: counts.deals != null ? `${counts.deals} total` : 'Revenue List',
      trigger: 'Pipeline ke saare open, won aur lost deals list view me yahin dikhte hain.',
      action: 'Proposal/Quotation share karo (v1/v2 + view tracking) → deal win hone par "Closed-Won" mark karo.',
      path: '/sales/deals',
      secondaryPath: '/sales/ai-copilot',
      secondaryLabel: 'AI Risk Alerts',
    },
    {
      num: 5,
      title: 'Clients',
      icon: FiBriefcase,
      badge: counts.clients != null ? `${counts.clients} clients` : 'Customer 360°',
      trigger: 'Deal "Closed-Won" mark hote hi customer automatically Clients me ban/link ho jata hai.',
      action: 'Client 360° me invoices, paid/pending balance, assets, renewals aur documents manage karo.',
      path: '/sales/clients',
      secondaryPath: '/sales/renewals',
      secondaryLabel: 'AMC & Renewals',
    },
    {
      num: 6,
      title: 'Daily Activity',
      icon: FiTrendingUp,
      badge: 'Auto-Logged',
      trigger: 'Har call, remark, follow-up, WhatsApp reply aur field GPS visit automatic record hota hai.',
      action: 'Manager & sales rep shaam ko yahan check karein ki aaj kitni calls, remarks & conversions hue.',
      path: '/sales/daily-activity',
      secondaryPath: '/sales/field-visits',
      secondaryLabel: 'Field GPS Visits',
    },
    {
      num: 7,
      title: 'Sales Planner',
      icon: FiCalendar,
      badge: 'Smart Forecast',
      trigger: 'Active leads + due dates + deal probability se daily briefing automatically calculate hoti hai.',
      action: 'Roz subah open karke top 10 priority leads aur expected monthly revenue dekho.',
      path: '/sales/planner',
      secondaryPath: '/sales/targets',
      secondaryLabel: 'Targets & Briefing',
    },
    {
      num: 8,
      title: 'Lead Tracking',
      icon: FiCpu,
      badge: 'Funnel Audit',
      trigger: 'Har lead ke stage changes & source performance se real-time funnel banta hai.',
      action: 'Dekho kaunsi source (Meta/Website/Referral) best convert ho rahi hai aur kahan leads stuck hain.',
      path: '/sales/leads/tracking',
      secondaryPath: '/reports',
      secondaryLabel: 'Full Reports',
    },
  ];

  return (
    <div className="pro-page">
      <SalesWorkflowStepper active="tracking" />

      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">
            <FiCompass /> Sales CRM Flow Prototype &amp; Control Map
          </h1>
          <p className="pro-hero-sub">
            Ek hi jagah par samjho aur manage karo: Lead → Follow-up → Pipeline → Deal → Client → Activity, Planner, Tracking &amp; Super Admin controls.
          </p>
        </div>
        <div className="pro-hero-actions">
          <Link to="/sales/leads/new" className="pro-btn pro-btn-primary">+ Add New Lead</Link>
          <Link to="/sales/power-dialer" className="pro-btn pro-btn-emerald">
            <FiPhoneCall /> Start Power Dialer
          </Link>
          <Link to="/hrm/workflow" className="pro-btn pro-btn-ghost">
            HRM Flow <FiArrowRight />
          </Link>
        </div>
      </div>

      <div className="pro-tabs" style={{ marginBottom: 18 }}>
        <button type="button" className={`pro-tab ${tab === 'flow' ? 'active' : ''}`} onClick={() => switchTab('flow')}>
          <FiLayers /> End-to-End Sales Flow
        </button>
        <button type="button" className={`pro-tab ${tab === 'routine' ? 'active' : ''}`} onClick={() => switchTab('routine')}>
          <FiCheckCircle /> Daily Rep Routine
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
        <div className="pro-grid-3" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-warning" style={{ alignSelf: 'flex-start' }}>MORNING · 10:00 AM</span>
            <h3 style={{ margin: 0 }}>Plan &amp; Clear Urgent Calls</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/sales/planner">Sales Planner</Link> kholkar top priority leads dekho.</li>
              <li><Link to="/sales/followups">Follow-ups</Link> me <strong>Overdue</strong> aur <strong>Due Today</strong> clear karo.</li>
              <li><Link to="/sales/power-dialer">Power Dialer</Link> chala kar ek-ek karke saari calls niptao.</li>
            </ul>
          </div>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-primary" style={{ alignSelf: 'flex-start' }}>AFTERNOON · 12:00 – 5:00 PM</span>
            <h3 style={{ margin: 0 }}>Qualify, Quote &amp; Move Pipeline</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/sales/leads">Leads</Link> me naye inquiries ko 15 min me call/WhatsApp karo.</li>
              <li>Voice Note se Hinglish remark &amp; next date/time save karo.</li>
              <li>Interested lead ko Convert karke <Link to="/sales/pipeline">Pipeline</Link> &amp; <Link to="/sales/proposals">Quotations</Link> bhejo.</li>
            </ul>
          </div>
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="pro-badge pro-badge-success" style={{ alignSelf: 'flex-start' }}>EVENING · 6:00 PM</span>
            <h3 style={{ margin: 0 }}>Review Activity &amp; Funnel</h3>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8 }}>
              <li><Link to="/sales/daily-activity">Daily Activity</Link> me aaj ka call/remark count verify karo.</li>
              <li><Link to="/sales/leads/tracking">Lead Tracking</Link> me stuck stages aur conversion check karo.</li>
              <li><Link to="/sales/deals">Deals</Link> won mark karke Client 360° invoice ready rakho.</li>
            </ul>
          </div>
        </div>
      )}

      {tab === 'admin' && isAdminUser && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
          {ADMIN_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.num} className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      background: '#eef2ff',
                      color: '#4338ca',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>ADMIN CONTROL #{step.num}</div>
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
          <div className="pro-card" style={{ gridColumn: '1 / -1', background: 'linear-gradient(135deg, #0f172a, #312e81)', color: '#fff', border: 'none' }}>
            <h3 style={{ margin: '0 0 6px', color: '#fff' }}><FiFileText style={{ verticalAlign: 'middle', marginRight: 6 }} />Quick Tip: Clean Permission Model</h3>
            <p style={{ margin: 0, fontSize: 13.5, color: '#e2e8f0', lineHeight: 1.6 }}>
              Kisi bhi employee (jaise <strong>Prashant Kumar</strong>) ko sirf <strong>Sales CRM</strong> dikhane ke liye: <strong>Plans &amp; Quotas → Organization 360° → Subscription &amp; Quotas → Allowed Industry Suites → Clear All (General CRM Only)</strong> save karein. Super Admin ko hamesha saare 11 suites &amp; cross-tenant controls visible rahenge.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
