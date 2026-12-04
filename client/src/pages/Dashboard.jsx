import { useEffect, useState, lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useIndustrySuite } from '../context/IndustrySuiteContext';

const SuperAdminDashboard = lazy(() => import('./Dashboard/SuperAdminDashboard'));
const AdminEmployeeDashboard = lazy(() => import('./Dashboard/AdminEmployeeDashboard'));
const AdminHRMDashboard = lazy(() => import('./Dashboard/AdminHRMDashboard'));
const EmployeeDashboard = lazy(() => import('./Dashboard/EmployeeDashboard'));
const FinanceDashboard = lazy(() => import('./finance/FinanceDashboard'));
const SalesDashboard = lazy(() => import('./sales/SalesDashboard'));
const MarketingDashboard = lazy(() => import('./marketing/MarketingDashboard'));
const RealEstateDashboard = lazy(() => import('./realEstate/RealEstateDashboard'));
const GymDashboard = lazy(() => import('./gym/GymDashboard'));
const HealthcareDashboard = lazy(() => import('./healthcare/HealthcareDashboard'));
const AutomotiveDashboard = lazy(() => import('./automotive/AutomotiveDashboard'));
const ConstructionDashboard = lazy(() => import('./construction/ConstructionDashboard'));
const ManufacturingDashboard = lazy(() => import('./manufacturing/ManufacturingDashboard'));
const RestaurantDashboard = lazy(() => import('./restaurant/RestaurantDashboard'));
const SalonDashboard = lazy(() => import('./salon/SalonDashboard'));
const TravelDashboard = lazy(() => import('./travel/TravelDashboard'));
const RetailDashboard = lazy(() => import('./retail/RetailDashboard'));
import {
  FiUsers,
  FiDollarSign,
  FiTrendingUp,
  FiBriefcase,
  FiClock,
  FiCalendar,
  FiCheckCircle,
  FiFileText,
  FiDollarSign as FiPayroll,
  FiPlus,
  FiEdit,
  FiUser,
  FiBriefcase as FiSkills,
} from 'react-icons/fi';
import Loader from '../components/common/Loader';

import '../styles/dashboard.css';

const Dashboard = () => {
  const { user, isAdmin, isSuperAdmin, isEmployee, hasModuleAccess, roleSlug } = useAuth();
  const { availableSuites, activeSuiteId } = useIndustrySuite();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(false);
  }, [isAdmin, isSuperAdmin, isEmployee, roleSlug]);

  if (loading) {
    return <Loader />;
  }

  // Super Admin Dashboard - Full system overview
  if (isSuperAdmin) {
    return <Suspense fallback={<Loader />}><SuperAdminDashboard /></Suspense>;
  }

  const hasSalesAccess = hasModuleAccess('sales');
  const hasHrmAccess = hasModuleAccess('hrm');
  const hasFinanceAccess = hasModuleAccess('finance');
  const hasMarketingAccess = hasModuleAccess('marketing');
  const isNonSalesDepartmentRole =
    roleSlug.startsWith('hrm_') ||
    roleSlug.startsWith('finance_') ||
    roleSlug.startsWith('operations_') ||
    roleSlug.startsWith('management_');

  // Tenant Industry Dashboard routing ONLY for users with Sales vertical access
  // Regular employees (e.g. Developers), HR, Finance, and Operations users never get routed to Sales verticals
  const rawCompanyIndustry = user?.company?.industry?.toLowerCase()?.trim() || '';
  const candidateIndustry =
    activeSuiteId && activeSuiteId !== 'all'
      ? activeSuiteId
      : rawCompanyIndustry && rawCompanyIndustry !== 'general' && rawCompanyIndustry !== 'all'
      ? rawCompanyIndustry
      : '';
  const isSuiteAllowedForUser = !candidateIndustry || (availableSuites || []).some((s) => s.id === candidateIndustry);
  const companyIndustry = isSuiteAllowedForUser ? candidateIndustry : '';
  if (hasSalesAccess && !isNonSalesDepartmentRole && companyIndustry && companyIndustry !== 'all') {
    switch (companyIndustry) {
      case 'real-estate':
        return <Suspense fallback={<Loader />}><RealEstateDashboard /></Suspense>;
      case 'gym':
        return <Suspense fallback={<Loader />}><GymDashboard /></Suspense>;
      case 'healthcare':
        return <Suspense fallback={<Loader />}><HealthcareDashboard /></Suspense>;
      case 'automotive':
        return <Suspense fallback={<Loader />}><AutomotiveDashboard /></Suspense>;
      case 'construction':
        return <Suspense fallback={<Loader />}><ConstructionDashboard /></Suspense>;
      case 'manufacturing':
        return <Suspense fallback={<Loader />}><ManufacturingDashboard /></Suspense>;
      case 'restaurant':
        return <Suspense fallback={<Loader />}><RestaurantDashboard /></Suspense>;
      case 'salon':
        return <Suspense fallback={<Loader />}><SalonDashboard /></Suspense>;
      case 'travel':
        return <Suspense fallback={<Loader />}><TravelDashboard /></Suspense>;
      case 'retail':
        return <Suspense fallback={<Loader />}><RetailDashboard /></Suspense>;
      case 'institute':
        return <Navigate to="/institute/admissions" replace />;
      default:
        break;
    }
  }

  // Module / Department Admin Dashboards
  if (isAdmin) {
    if (roleSlug === 'hrm_admin' || (hasHrmAccess && !hasSalesAccess && !hasFinanceAccess)) {
      return <Suspense fallback={<Loader />}><AdminHRMDashboard /></Suspense>;
    }
    if (roleSlug === 'finance_manager' || (hasFinanceAccess && !hasSalesAccess && !hasHrmAccess)) {
      return <Suspense fallback={<Loader />}><FinanceDashboard /></Suspense>;
    }
    if (roleSlug.startsWith('sales') && hasSalesAccess) {
      return <Suspense fallback={<Loader />}><SalesDashboard /></Suspense>;
    }
    if (hasMarketingAccess && !hasSalesAccess) {
      return <Suspense fallback={<Loader />}><MarketingDashboard /></Suspense>;
    }
    if (roleSlug === 'admin') {
      return <Suspense fallback={<Loader />}><AdminEmployeeDashboard /></Suspense>;
    }
    return <Suspense fallback={<Loader />}><EmployeeDashboard /></Suspense>;
  }

  // Sales staff without a specialized vertical see Sales Dashboard
  if (hasSalesAccess && roleSlug.startsWith('sales')) {
    return <Suspense fallback={<Loader />}><SalesDashboard /></Suspense>;
  }

  // Standard Employees (e.g. Developers, IT, Operations/Support staff) - Personal Workspace Dashboard
  if (isEmployee || hasModuleAccess('dashboard') || hasModuleAccess('employee')) {
    return <Suspense fallback={<Loader />}><EmployeeDashboard /></Suspense>;
  }

  // If truly no access
  return (
    <div className="fade-in">
      <div className="page-header">
        <h1 className="page-title">Dashboard</h1>
      </div>
      <div className="page-content">
        <div className="card">
          <p style={{ textAlign: 'center', padding: '20px' }}>
            Welcome! Please contact your administrator for access.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;

