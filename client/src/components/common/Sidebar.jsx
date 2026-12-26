import { useLanguage } from '../../utils/language';
import QuickAccess from './QuickAccess';
import { useState, useEffect, useMemo } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSidebar } from '../../context/SidebarContext';
import { useIndustrySuite } from '../../context/IndustrySuiteContext';
import { useBranding } from '../../context/BrandingContext';
import { INDUSTRY_SUITES } from '../../constants/industrySuites';
import {
  FiLayout,
  FiUsers,
  FiUser,
  FiDollarSign,
  FiTrendingUp,
  FiBriefcase,
  FiSettings,
  FiClock,
  FiCalendar,
  FiCheckCircle,
  FiFileText,
  FiChevronRight,
  FiChevronLeft,
  FiBarChart2,
  FiTarget,
  FiShoppingBag,
  FiCreditCard,
  FiPackage,
  FiMail,
  FiSearch,
  FiPercent,
  FiPieChart,
  FiX,
  FiGrid,
  FiActivity,
  FiBell,
  FiLayers,
  FiGlobe,
  FiZap,
  FiMapPin,
  FiCpu,
  FiRepeat,
  FiShield,
  FiKey,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import './Sidebar.css';

const Sidebar = ({ shortcutSlot }) => {
  const { t } = useLanguage();
  const { user, hasModuleAccess, isAdmin, isSuperAdmin, roleSlug } = useAuth();
  const { currentSuite, activeSuiteId, isAllSuites, availableSuites } = useIndustrySuite();
  const { branding } = useBranding();
  const { isOpen, toggleSidebar, activeModule, setActiveModule, closeSidebar, openSidebar } = useSidebar();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [expandedMenus, setExpandedMenus] = useState({});

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Disable body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobile && isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobile, isOpen]);

  // Determine active module based on path
  useEffect(() => {
    const path = location.pathname;
    if (path === '/' || path === '/dashboard' || path.startsWith('/super-admin/') || path === '/help' || path === '/settings/marketplace') {
      setActiveModule('dashboard');
      return;
    }
    if (path === '/industry-hub') {
      if (activeModule !== 'industry_hub') setActiveModule('industry_hub');
      return;
    }
    if (path === '/subscription') {
      if (activeModule !== 'subscription') setActiveModule('subscription');
      return;
    }
    if (path === '/branches') {
      if (activeModule !== 'branches') setActiveModule('branches');
      return;
    }
    if (path === '/reports' || path.startsWith('/reports/')) {
      if (activeModule !== 'reports_analytics') setActiveModule('reports_analytics');
      return;
    }
    if (path === '/employees' || path.startsWith('/employees/')) {
      if (activeModule !== 'my-workspace') setActiveModule('my-workspace');
      return;
    }
    if (path === '/approvals/rules') {
      if (activeModule !== 'settings') setActiveModule('settings');
      return;
    }
    if (path.startsWith('/projects') || path.startsWith('/approvals') || path.startsWith('/company')) {
      if (activeModule !== 'my-workspace') setActiveModule('my-workspace');
      return;
    }
    if (path.startsWith('/hrm')) {
      if (activeModule !== 'hrm') setActiveModule('hrm');
    } else if (path.startsWith('/institute')) {
      if (activeModule !== 'institute') setActiveModule('institute');
    } else if (path.startsWith('/real-estate')) {
      if (activeModule !== 'real-estate') setActiveModule('real-estate');
    } else if (path.startsWith('/construction')) {
      if (activeModule !== 'construction') setActiveModule('construction');
    } else if (path.startsWith('/healthcare')) {
      if (activeModule !== 'healthcare') setActiveModule('healthcare');
    } else if (path.startsWith('/automotive')) {
      if (activeModule !== 'automotive') setActiveModule('automotive');
    } else if (path.startsWith('/travel')) {
      if (activeModule !== 'travel') setActiveModule('travel');
    } else if (path.startsWith('/manufacturing')) {
      if (activeModule !== 'manufacturing') setActiveModule('manufacturing');
    } else if (path.startsWith('/restaurant')) {
      if (activeModule !== 'restaurant') setActiveModule('restaurant');
    } else if (path.startsWith('/salon')) {
      if (activeModule !== 'salon') setActiveModule('salon');
    } else if (path.startsWith('/retail')) {
      if (activeModule !== 'retail') setActiveModule('retail');
    } else if (path.startsWith('/gym')) {
      if (activeModule !== 'gym') setActiveModule('gym');
    } else if (path.startsWith('/finance')) {
      if (activeModule !== 'finance') setActiveModule('finance');
    } else if (path.startsWith('/sales') || path.startsWith('/leads') || path.startsWith('/contacts')) {
      if (activeModule !== 'sales') setActiveModule('sales');
    } else if (path.startsWith('/marketing')) {
      if (activeModule !== 'marketing') setActiveModule('marketing');
    } else if (path.startsWith('/inventory') || path.startsWith('/support') || path.startsWith('/operations')) {
      if (activeModule !== 'operations') setActiveModule('operations');
    } else if (path.startsWith('/settings/branding')) {
      if (activeModule !== 'branding') setActiveModule('branding');
    } else if (path.startsWith('/settings')) {
      if (activeModule !== 'settings') setActiveModule('settings');
    } else if (path.startsWith('/automation')) {
      if (activeModule !== 'automation') setActiveModule('automation');
    }
  }, [location.pathname, activeModule, setActiveModule]);


  const handlePrimaryClick = (moduleKey, hasSubItems, path) => {
    const isSameModule = activeModule === moduleKey;

    if (hasSubItems) {
      const defaultModulePath = {
        sales: '/sales',
        subscription: '/subscription',
        industry_hub: '/industry-hub',
        institute: '/institute/admissions',
        'real-estate': '/real-estate',
        construction: '/construction',
        healthcare: '/healthcare',
        automotive: '/automotive',
        travel: '/travel',
        manufacturing: '/manufacturing',
        restaurant: '/restaurant',
        salon: '/salon',
        retail: '/retail',
        gym: '/gym',
        hrm: '/hrm',
        finance: '/finance',
        marketing: '/marketing',
        operations: '/support',
        reports_analytics: '/reports',
        'my-workspace': '/employees/me',
        dashboard: '/dashboard',
        branding: '/settings/branding',
        automation: '/automation/workflows',
        settings: '/settings',
        branches: '/branches',
      }[moduleKey] || path;

      if (isSameModule) {
        if (
          moduleKey === 'my-workspace' &&
          !location.pathname.startsWith('/employees') &&
          !location.pathname.startsWith('/projects') &&
          !location.pathname.startsWith('/approvals') &&
          !location.pathname.startsWith('/company')
        ) {
          openSidebar();
          if (defaultModulePath && location.pathname !== defaultModulePath) {
            navigate(defaultModulePath);
          }
        } else {
          // Clicking the currently active module toggles the secondary drawer
          toggleSidebar();
        }
      } else {
        // Clicking a different module selects it and opens the drawer
        setActiveModule(moduleKey);
        openSidebar();

        if (defaultModulePath && location.pathname !== defaultModulePath) {
          navigate(defaultModulePath);
        }
      }
      return;
    }

    setActiveModule(moduleKey);
    closeSidebar();
    if (path && location.pathname !== path) {
      navigate(path);
    }
  };

  // Define Groups / Modules for Primary Rail
  // Dynamically configured according to the active SaaS industry suite & user permissions
  const navigation = useMemo(() => {
    const isCompanyAdmin = isSuperAdmin || roleSlug === 'admin';
    const isManagerOrAdmin = isAdmin || isSuperAdmin || roleSlug?.endsWith('_manager');
    const canManageSalesAutomation = isCompanyAdmin || roleSlug === 'sales_manager';
    const canViewReports =
      isManagerOrAdmin ||
      hasModuleAccess('reports_analytics');

    // Determine the active industry module(s) only for users with Sales vertical access
    let industryRailModules = [];

    if (!isAllSuites && currentSuite && (isSuperAdmin || hasModuleAccess('sales'))) {
      // User or tenant selected a specific vertical (e.g. Real Estate, Clinic, Coaching)
      industryRailModules = [
        {
          key: currentSuite.id,
          label: currentSuite.shortName,
          icon: currentSuite.icon,
          access: hasModuleAccess('sales'),
          subItems: currentSuite.subItems,
        },
      ];
    } else if (isAllSuites || (activeSuiteId === 'all' && availableSuites.length > 1 && hasModuleAccess('sales'))) {
      // In all-suites mode, check if user is currently browsing an industry
      const browsingSuite = INDUSTRY_SUITES.find((s) => s.id === activeModule);
      if (browsingSuite) {
        industryRailModules = [
          {
            key: browsingSuite.id,
            label: browsingSuite.shortName,
            icon: browsingSuite.icon,
            access: true,
            subItems: browsingSuite.subItems,
          },
        ];
      }
    }

    return [
      {
        key: 'dashboard',
        label: 'Home',
        icon: FiLayout,
        path: '/dashboard',
        access: true,
        subItems: [
          { path: '/dashboard', label: 'Overview', icon: FiLayout },
          ...(isSuperAdmin ? [{ path: '/super-admin/cashflow', label: 'Deal Cashflow & Expenses', icon: FiCreditCard }] : []),
          ...(isSuperAdmin ? [{ path: '/super-admin/ops-health', label: 'Ops Health & Webhooks', icon: FiActivity }] : []),
          ...(isSuperAdmin ? [{ path: '/super-admin/feature-flags', label: 'Flags & Broadcasts', icon: FiZap }] : []),
          ...(isSuperAdmin ? [{ path: '/industry-hub', label: 'Suites Hub', icon: FiLayers }] : []),
          { path: '/help', label: 'Help Center', icon: FiFileText },
          ...(canViewReports ? [{ path: '/reports', label: 'Reports & Analytics', icon: FiBarChart2 }] : []),
          ...(isCompanyAdmin ? [
            { path: '/settings/setup-wizard', label: 'Setup Wizard', icon: FiZap },
            { path: '/subscription', label: 'Plans & Quotas', icon: FiCreditCard },
            { path: '/branches', label: 'Branch Hub', icon: FiMapPin },
            { path: '/automation/workflows', label: 'Workflow Automations', icon: FiZap },
            { path: '/settings/branding', label: 'Brand & Theme', icon: FiLayers },
            { path: '/settings/integrations', label: 'SMTP, API & Backups', icon: FiKey },
            { path: '/settings/marketplace', label: 'Apps Marketplace', icon: FiGrid },
          ] : []),
          { path: '/settings/security', label: 'Security & Privacy', icon: FiShield },
          ...(canManageSalesAutomation ? [
            { path: '/industry/automation', label: 'Booking & Retention', icon: FiCalendar },
            { path: '/settings/audit-logs', label: 'Audit Trail', icon: FiShield },
          ] : []),
          ...(isSuperAdmin ? [{ path: '/settings', label: 'System Settings', icon: FiSettings }] : []),
        ],
      },
      {
        key: 'my-workspace',
        label: 'My Workspace',
        icon: FiUser,
        path: '/employees/me',
        access: true,
        subItems: [
          { path: '/employees/me', label: 'My Profile', icon: FiUser },
          { path: '/employees/my-attendance', label: 'My Attendance', icon: FiClock },
          { path: '/hrm/attendance/regularizations', label: 'Regularisations', icon: FiCheckCircle },
          { path: '/employees/assets', label: 'My Assets', icon: FiPackage },
          { path: '/employees/my-leaves', label: 'My Leaves', icon: FiCalendar },
          { path: '/employees/tasks', label: 'My Tasks', icon: FiCheckCircle },
          { path: '/projects', label: 'Projects', icon: FiBriefcase },
          { path: '/employees/daily-updates', label: 'Daily Work Update', icon: FiActivity },
          ...(isManagerOrAdmin ? [{ path: '/approvals', label: 'Approvals Hub', icon: FiCheckCircle }] : []),
          { path: '/company/announcements', label: 'Notice Board', icon: FiBell },
          { path: '/employees/timesheets', label: 'My Timesheets', icon: FiFileText },
          { path: '/employees/performance', label: 'My Performance', icon: FiTrendingUp },
          { path: '/employees/salary-slips', label: 'Salary Slips', icon: FiDollarSign },
          { path: '/employees/reimbursements', label: 'Reimbursements', icon: FiCreditCard },
        ],
      },
      ...industryRailModules,
      {
        key: 'sales',
        label: 'Sales CRM',
        icon: FiTrendingUp,
        access: hasModuleAccess('sales'),
        subItems: [
          { path: '/sales', label: 'Dashboard', icon: FiLayout },
          { path: '/sales/planner', label: 'Sales planner', icon: FiTrendingUp },
          { path: '/sales/leads', label: 'Leads', icon: FiUsers },
          { path: '/sales/leads/tracking', label: 'Tracking', icon: FiTrendingUp },
          { path: '/sales/followups', label: 'Follow-ups', icon: FiClock },
          { path: '/sales/daily-activity', label: 'Daily Activity', icon: FiActivity },
          { path: '/sales/field-visits', label: 'Field Visits GPS', icon: FiMapPin },
          { path: '/sales/targets', label: 'Targets & Briefing', icon: FiTarget },
          { path: '/sales/ai-copilot', label: 'AI Copilot & Scores', icon: FiCpu },
          { path: '/sales/ai-calling', label: 'AI Calling', icon: FiCpu },
          { path: '/sales/call-summary', label: 'Call AI & Replies', icon: FiCpu },
          { path: '/sales/customer-success', label: 'NPS & Health', icon: FiActivity },
          ...(isManagerOrAdmin ? [{ path: '/sales/commissions', label: 'Commissions', icon: FiDollarSign }] : []),
          ...(isManagerOrAdmin ? [{ path: '/sales/routing', label: 'Routing & Portals', icon: FiRepeat }] : []),
          { path: '/sales/whatsapp-inbox', label: 'WhatsApp Inbox', icon: FaWhatsapp },
          { path: '/sales/meeting-links', label: 'Meeting Links', icon: FiCalendar },
          { path: '/calendar', label: 'Calendar', icon: FiCalendar },
          { path: '/sales/pipeline', label: 'Pipeline', icon: FiBarChart2 },
          { path: '/sales/deals', label: 'Deals', icon: FiDollarSign },
          { path: '/sales/clients', label: 'Clients', icon: FiBriefcase },
          { path: '/sales/renewals', label: 'AMC & Renewals', icon: FiRepeat },
          { path: '/sales/contracts', label: 'Contracts & e-Sign', icon: FiFileText },
          { path: '/sales/partners', label: 'Partners', icon: FiUsers },
          ...(isManagerOrAdmin ? [{ path: '/sales/freelancers', label: 'Freelancers', icon: FiUsers }] : []),
          { path: '/industry/pos', label: 'Universal POS', icon: FiShoppingBag },
          { path: '/contacts', label: 'Contacts', icon: FiUsers },
          { path: '/sales/form-builder', label: 'Web Forms', icon: FiGlobe },
          { path: '/sales/web-widget', label: 'Web Chat Widget', icon: FiGlobe },
          { path: '/sales/proposals', label: 'Documents', icon: FiFileText },
        ],
      },
      {
        key: 'hrm',
        label: 'HRM',
        icon: FiBriefcase,
        access: hasModuleAccess('hrm'),
        subItems: [
          { path: '/hrm', label: 'Dashboard', icon: FiLayout },
          { path: '/hrm/attendance', label: 'Attendance', icon: FiClock },
          { path: '/hrm/attendance/regularizations', label: 'Regularisations', icon: FiCheckCircle },
          { path: '/hrm/leaves', label: 'Leaves', icon: FiCalendar },
          { path: '/hrm/directory', label: 'Directory', icon: FiUsers },
          { path: '/hrm/org-chart', label: 'Org Chart', icon: FiLayers },
          { path: '/hrm/onboarding', label: 'Onboarding', icon: FiCheckCircle },
          { path: '/employees/assets', label: 'Assets', icon: FiPackage },
          ...(isAdmin || isSuperAdmin ? [{ path: '/hrm/timesheets', label: 'Timesheets', icon: FiFileText }] : []),
          { path: '/hrm/recruitment/jobs', label: 'Recruitment', icon: FiUsers },
          { path: '/hrm/performance', label: 'Performance', icon: FiTrendingUp },
          ...(isAdmin || isSuperAdmin ? [
            { path: '/admin/all-reviews', label: 'All Reviews', icon: FiFileText },
            { path: '/admin/appraisal-cycles', label: 'Appraisal Cycles', icon: FiCalendar },
          ] : []),
          { path: '/hrm/training', label: 'Training', icon: FiFileText },
          { path: '/hrm/lms', label: 'LMS & Certificates', icon: FiCheckCircle },
          { path: '/hrm/skills', label: 'Skills', icon: FiCheckCircle },
          { path: '/hrm/policies', label: 'Policies', icon: FiFileText },
          { path: '/hrm/exit', label: 'Exit Mgmt', icon: FiX },
          { path: '/hrm/analytics', label: 'Analytics', icon: FiBarChart2 },
          { path: '/hrm/reports', label: 'Reports', icon: FiFileText },
        ],
      },
      {
        key: 'finance',
        label: 'Finance',
        icon: FiDollarSign,
        access: hasModuleAccess('finance'),
        subItems: [
          { path: '/finance', label: 'Dashboard', icon: FiLayout },
          { path: '/finance/invoices', label: 'Invoices', icon: FiFileText },
          { path: '/finance/recurring-invoices', label: 'Recurring Invoices', icon: FiRepeat },
          { path: '/finance/credit-notes', label: 'Credit/Debit Notes', icon: FiFileText },
          { path: '/finance/payment-recovery', label: 'UPI & Recovery', icon: FiRepeat },
          { path: '/finance/payments', label: 'Payments', icon: FiCreditCard },
          { path: '/finance/expenses', label: 'Expenses', icon: FiShoppingBag },
          { path: '/finance/purchase-orders', label: 'Purchase Orders', icon: FiFileText },
          { path: '/finance/rfq', label: 'RFQ Comparison', icon: FiLayers },
          { path: '/finance/vendor-payables', label: 'Vendor Bills & TDS', icon: FiBriefcase },
          { path: '/finance/bank-reconciliation', label: 'Bank Reconciliation', icon: FiRepeat },
          { path: '/finance/ledger', label: 'Ledger / Day Book', icon: FiLayers },
          { path: '/finance/payroll', label: 'Payroll', icon: FiCreditCard },
          { path: '/finance/salary-structures', label: 'Salary Structures', icon: FiDollarSign },
          ...(isAdmin || isSuperAdmin || user?.role?.slug === 'accountant' ? [
            { path: '/finance/taxes', label: 'Tax Settings', icon: FiPercent },
            { path: '/finance/gst-compliance', label: 'GST & Tally Export', icon: FiFileText },
          ] : []),
          { path: '/finance/reports', label: 'Reports', icon: FiBarChart2 },
        ],
      },
      {
        key: 'marketing',
        label: 'Marketing',
        icon: FiTarget,
        access: hasModuleAccess('marketing'),
        subItems: [
          { path: '/marketing', label: 'Dashboard', icon: FiLayout },
          { path: '/marketing/campaigns', label: 'Campaigns', icon: FiTarget },
          { path: '/marketing/whatsapp', label: 'WhatsApp', icon: FaWhatsapp },
          { path: '/marketing/whatsapp-inbox', label: 'Live Inbox', icon: FaWhatsapp },
          { path: '/marketing/omnichannel', label: 'Omnichannel Inbox', icon: FiActivity },
          { path: '/marketing/emails', label: 'Emails', icon: FiMail },
          { path: '/marketing/segments', label: 'Segments', icon: FiUsers },
          { path: '/marketing/landing-pages', label: 'Landing Pages', icon: FiGlobe },
          { path: '/marketing/sequences', label: 'Drip Sequences', icon: FiZap },
          { path: '/marketing/roas', label: 'Ad Spend & ROAS', icon: FiTrendingUp },
        ],
      },
      {
        key: 'operations',
        label: 'Operations',
        icon: FiGrid,
        access: isSuperAdmin || hasModuleAccess('inventory') || hasModuleAccess('support'),
        subItems: [
          { path: '/inventory/products', label: 'Inventory', icon: FiPackage, access: isSuperAdmin || hasModuleAccess('inventory') },
          { path: '/inventory/warehouses', label: 'Warehouses', icon: FiLayers, access: isSuperAdmin || hasModuleAccess('inventory') },
          { path: '/operations/service-jobs', label: 'Field Service / AMC', icon: FiClock, access: true },
          { path: '/support', label: 'Support', icon: FiCheckCircle, access: isSuperAdmin || hasModuleAccess('support') },
          { path: '/support/knowledge-base', label: 'Knowledge Base', icon: FiFileText, access: isSuperAdmin || hasModuleAccess('support') || isCompanyAdmin },
        ].filter((item) => item.access),
      },
      {
        key: 'reports_analytics',
        label: 'Reports',
        icon: FiBarChart2,
        access: isSuperAdmin || hasModuleAccess('reports_analytics'),
        subItems: [
          { path: '/reports', label: 'Overview', icon: FiBarChart2 },
          { path: '/reports/builder', label: 'Report Builder', icon: FiFileText },
        ],
      },
      {
        key: 'industry_hub',
        label: isAllSuites ? 'Suites Hub' : 'Switch Suite',
        icon: FiLayers,
        access: isSuperAdmin || (hasModuleAccess('sales') && Boolean(availableSuites) && availableSuites.length > 1),
        subItems: [
          ...(isSuperAdmin ? [{ path: '/industry-hub', label: 'All 11 Suites Hub', icon: FiLayers }] : []),
          ...(availableSuites || []).map((s) => ({
            path: s.defaultPath,
            label: s.shortName,
            icon: s.icon,
          })),
        ],
      },
      {
        key: 'subscription',
        label: 'Plans & Quotas',
        icon: FiCreditCard,
        access: isCompanyAdmin,
        path: '/subscription',
        subItems: [
          { path: '/subscription', label: 'Subscription Plan', icon: FiCreditCard },
        ],
      },
      {
        key: 'branches',
        label: 'Branch Hub',
        icon: FiMapPin,
        access: isCompanyAdmin,
        path: '/branches',
        subItems: [
          { path: '/branches', label: 'Branch Directory', icon: FiMapPin },
        ],
      },
      {
        key: 'branding',
        label: 'Brand & Theme',
        icon: FiLayers,
        access: isCompanyAdmin,
        path: '/settings/branding',
        subItems: [
          { path: '/settings/branding', label: 'White-Label Branding', icon: FiLayers },
        ],
      },
      {
        key: 'automation',
        label: 'Automations',
        icon: FiZap,
        access: isCompanyAdmin,
        path: '/automation/workflows',
        subItems: [
          { path: '/automation/workflows', label: 'Workflow Rules', icon: FiZap },
          { path: '/automation/builder', label: 'Visual Builder', icon: FiLayers },
        ],
      },
      {
        key: 'settings',
        label: 'Settings',
        icon: FiSettings,
        access: canManageSalesAutomation,
        path: isSuperAdmin ? '/settings' : '/settings/audit-logs',
        subItems: [
          ...(isSuperAdmin ? [{ path: '/settings', label: 'System Settings', icon: FiSettings }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/saas-billing', label: 'Quotas & Add-Ons', icon: FiCreditCard }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/sso', label: 'SSO & Mobile', icon: FiKey }] : []),
          ...(isCompanyAdmin ? [{ path: '/approvals/rules', label: 'Approval Rules', icon: FiShield }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/integrations', label: 'SMTP, API & Backups', icon: FiKey }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/role-permissions', label: 'Role Permissions', icon: FiShield }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/custom-fields', label: 'Custom Fields', icon: FiLayers }] : []),
          { path: '/settings/saved-views', label: 'Saved Views', icon: FiTarget },
          ...(isCompanyAdmin ? [{ path: '/settings/data-center', label: 'Data Export & Demo', icon: FiFileText }] : []),
          ...(isCompanyAdmin ? [{ path: '/settings/document-vault', label: 'Document e-Vault', icon: FiShield }] : []),
          { path: '/settings/referrals', label: 'Referral Portal', icon: FiTrendingUp },
          { path: '/settings/recycle-bin', label: 'Recycle Bin', icon: FiRepeat },
          { path: '/settings/audit-logs', label: 'Audit Trail', icon: FiShield },
        ],
      },
    ];
  }, [isAllSuites, activeSuiteId, currentSuite, availableSuites, activeModule, hasModuleAccess, isAdmin, isSuperAdmin, roleSlug, user]);

  const primaryModules = navigation.map(group => ({
    ...group, label: t(group.label), english: group.label,
    subItems: group.subItems?.map(item => ({ ...item, label: t(item.label), english: item.label })),
  }));

  // Toggle function for mobile menus
  const toggleMobileMenu = (key) => {
    setExpandedMenus(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const getSecondaryTitle = () => {
    const module = primaryModules.find(m => m.key === activeModule) || primaryModules[0];
    return module ? module.label : '';
  };

  const currentSubItems = primaryModules.find(m => m.key === activeModule)?.subItems || primaryModules[0]?.subItems || [];

  // Mobile Menu Render Item
  const renderMobileItem = (module) => {
    const hasSubItems = module.subItems && module.subItems.length > 0;
    const isExpanded = expandedMenus[module.key];

    if (hasSubItems) {
      return (
        <div key={module.key} className="mobile-nav-group">
          <button type="button" aria-expanded={isExpanded}
            className={`mobile-nav-item parent ${activeModule === module.key ? 'active' : ''}`}
            onClick={() => toggleMobileMenu(module.key)}
          >
            <div className="mobile-nav-content">
              <module.icon className="mobile-icon" />
              <span>{module.label}</span>
            </div>
            <span className={`mobile-expand-icon ${isExpanded ? 'rotated' : ''}`}>
              <FiChevronRight />
            </span>
          </button>
          <div inert={!isExpanded} className={`mobile-subitems ${isExpanded ? 'expanded' : ''}`}>
            {module.subItems.map((sub, idx) => (
              <NavLink
                key={idx}
                to={sub.path}
                className={({ isActive }) => `mobile-subitem ${isActive ? 'active' : ''}`}
                onClick={closeSidebar} // Close drawer on navigation
              >
                {sub.icon && <sub.icon className="sub-icon" />}
                <span>{sub.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      );
    } else {
      return (
        <NavLink
          key={module.key}
          to={module.path}
          className={({ isActive }) => `mobile-nav-item ${isActive ? 'active' : ''}`}
          onClick={closeSidebar}
        >
          <div className="mobile-nav-content">
            <module.icon className="mobile-icon" />
            <span>{module.label}</span>
          </div>
        </NavLink>
      );
    }
  };

  const tools = <QuickAccess shortcutSlot={shortcutSlot} key={user?._id || user?.id} accountId={user?._id || user?.id} modules={primaryModules} closeSidebar={closeSidebar} />;

  if (isMobile) {
    return (
      <>
        <div
          className={`sidebar-overlay ${isOpen ? 'active' : ''}`}
          onClick={closeSidebar}
        />
        {tools}
        <aside inert={!isOpen} className={`sidebar-mobile-drawer ${isOpen ? 'open' : ''}`}>
          <div className="mobile-logo">
            {branding?.logo ? (
              <img src={branding.logo} alt={branding.companyDisplayName || 'Logo'} style={{ height: 34, width: 'auto', objectFit: 'contain' }} />
            ) : (
              <img src="/radhix-logo.png" alt="Radhix Technologies" style={{ height: 34, width: "auto" }} />
            )}
          </div>
          <nav className="mobile-nav">
            {primaryModules.filter(m => m.access).map(module => renderMobileItem(module))}
          </nav>
        </aside>
      </>
    );
  }

  return (
    <>
      <div className={`sidebar-overlay ${isOpen && isMobile ? 'active' : ''}`} onClick={closeSidebar} />

      {tools}
      {/* PRIMARY RAIL */}
      <aside className="sidebar-primary">
        <div
          className="primary-logo"
          onClick={() => {
            navigate('/dashboard');
            setActiveModule('dashboard');
          }}
          style={{ cursor: 'pointer' }}
          title="Go to Dashboard"
        >
          {branding?.logo ? (
            <img src={branding.logo} alt={branding.companyDisplayName || 'Logo'} style={{ width: 36, height: 36, objectFit: 'contain' }} />
          ) : (
            <img src="/radhix-icon.png" alt="Radhix" style={{ width: 36, height: 36, objectFit: "contain" }} />
          )}
        </div>
        <nav className="primary-nav">
          {primaryModules.filter(m => m.access).map(module => (
            <button type="button"
              key={module.key}
              className={`primary-item ${activeModule === module.key ? 'active' : ''}`}
              onClick={() => handlePrimaryClick(module.key, !!(module.subItems && module.subItems.length > 0), module.path)}
              title={module.label}
            >
              <module.icon className="primary-icon" />
              <span className="primary-label">{t({ 'My Workspace': 'My work', 'Plans & Quotas': 'Plans', 'Brand & Theme': 'Brand', 'Automations': 'Automate' }[module.english] || module.label)}</span>
            </button>
          ))}
        </nav>
        <div className="primary-footer">
          <button
            type="button"
            className="rail-toggle-btn"
            onClick={() => toggleSidebar()}
            aria-label={isOpen ? "Collapse sidebar" : "Expand sidebar"}
            title={isOpen ? "Collapse sidebar (Ctrl+B)" : "Expand sidebar (Ctrl+B)"}
          >
            {isOpen ? <FiChevronLeft /> : <FiChevronRight />}
          </button>
        </div>
      </aside>

      {/* SECONDARY PANEL */}
      <aside inert={!isOpen || !currentSubItems.length} className={`sidebar-secondary ${isOpen && currentSubItems.length > 0 ? 'open' : ''}`}>
        <div className="secondary-header">
          <h3>{getSecondaryTitle()}</h3>
          <button
            type="button"
            className="secondary-close-btn"
            onClick={() => closeSidebar()}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <FiChevronLeft />
          </button>
        </div>
        <div className="secondary-content">
          {currentSubItems.map((item, idx) => (
            <NavLink
              key={idx}
              to={item.path}
              className={({ isActive }) => `secondary-item ${isActive ? 'active' : ''}`}
              end
            >
              {item.icon && <item.icon className="secondary-icon" />}
              <span>{item.label}</span>
            </NavLink>
          ))}
          {currentSubItems.length === 0 && (
            <div className="secondary-empty">
              No options available
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
