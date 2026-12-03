import { Navigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useIndustrySuite } from '../../context/IndustrySuiteContext';
import Loader from './Loader';

const ProtectedRoute = ({ children, requiredRole, allowedRoles, requiredModule, allowedModules, requiredSuite }) => {
  const { user, loading, hasModuleAccess } = useAuth();
  const { availableSuites } = useIndustrySuite();

  if (loading) {
    return <Loader />;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const roleSlug = typeof user.role === 'string' ? user.role : user.role?.slug || '';
  const isSuperAdmin = roleSlug === 'super_admin';

  if (requiredRole && !isSuperAdmin && roleSlug !== requiredRole) {
    return <Navigate to="/dashboard" replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !isSuperAdmin && !allowedRoles.includes(roleSlug)) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requiredModule && !isSuperAdmin && !hasModuleAccess(requiredModule)) {
    return <Navigate to="/dashboard" replace />;
  }

  if (
    Array.isArray(allowedModules) &&
    allowedModules.length > 0 &&
    !isSuperAdmin &&
    !allowedModules.some((mod) => hasModuleAccess(mod))
  ) {
    return <Navigate to="/dashboard" replace />;
  }

  if (requiredSuite && !isSuperAdmin) {
    const canUseSuite = (availableSuites || []).some((s) => s.id === requiredSuite);
    if (!canUseSuite) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children;
};

export default ProtectedRoute;

