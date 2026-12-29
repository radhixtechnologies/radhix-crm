import { storageKey } from '../utils/stageQueue.mjs';
import { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext();

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

const SESSION_STORAGE_KEYS = [
  'token',
  'sessionId',
  'user',
  'radhix_active_industry_suite',
  'radhix_impersonation_backup',
  'radhix_crm_branding',
];

const clearSessionArtifacts = () => {
  try {
    SESSION_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
    sessionStorage.removeItem(storageKey);
    sessionStorage.removeItem('crm:notification-reads:v1');
  } catch {
    // ignore storage errors
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const token = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');
      if (token && storedUser) {
        return JSON.parse(storedUser);
      }
    } catch {
      // fallback
    }
    return null;
  });
  const [loading, setLoading] = useState(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    // If user is already cached in localStorage, start immediately without blocking screen
    return !(token && storedUser);
  });

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (token && storedUser) {
        try {
          // Fetch logged-in user info from backend in background to keep data fresh
          const response = await authService.getMe();

          if (response.success && token === localStorage.getItem('token')) {
            let previousUser = null;
            try {
              previousUser = JSON.parse(localStorage.getItem('user') || 'null');
            } catch {
              previousUser = null;
            }
            const nextUser = previousUser?.isImpersonated
              ? {
                ...response.data,
                isImpersonated: true,
                impersonatedBy: previousUser.impersonatedBy || 'Super Admin',
              }
              : response.data;
            setUser(nextUser);
            localStorage.setItem('user', JSON.stringify(nextUser));
          }
        } catch (error) {
          if (error.response?.status === 401 && (!localStorage.getItem('token') || token === localStorage.getItem('token'))) {
            clearSessionArtifacts();
            setUser(null);
          }
        }
      }

      setLoading(false);
    };

    initAuth();
    const sessionChanged = event => {
      if (event.key !== 'token' && event.key !== null) return;
      if (event.oldValue === event.newValue && event.key !== null) return;
      window.location.reload();
    };
    window.addEventListener('storage', sessionChanged);
    return () => window.removeEventListener('storage', sessionChanged);
  }, []);

  const login = async (email, password, verificationCode) => {
    try {
      const response = await authService.login(email, password, verificationCode);

      if (response.success) {
        // Clear any leftover suite/branding/impersonation cache from previous login
        clearSessionArtifacts();

        // Save user & token
        localStorage.setItem("token", response.token);
        localStorage.setItem("sessionId", response.sessionId);
        localStorage.setItem("user", JSON.stringify(response.data));

        setUser(response.data);

      }

      return response;
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || "Login failed",
      };
    }
  };

  const signupWorkspace = async (workspaceData) => {
    try {
      const response = await authService.signupWorkspace(workspaceData);
      if (response.success) {
        clearSessionArtifacts();
        localStorage.setItem('token', response.token);
        if (response.sessionId) {
          localStorage.setItem('sessionId', response.sessionId);
        }
        localStorage.setItem('user', JSON.stringify(response.data));
        setUser(response.data);
      }
      return response;
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Workspace signup failed',
      };
    }
  };

  const acceptInvite = async (token, payload) => {
    try {
      const response = await authService.acceptInvite(token, payload);
      if (response.success) {
        clearSessionArtifacts();
        localStorage.setItem('token', response.token);
        if (response.sessionId) {
          localStorage.setItem('sessionId', response.sessionId);
        }
        localStorage.setItem('user', JSON.stringify(response.data));
        setUser(response.data);
      }
      return response;
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Unable to accept invitation',
      };
    }
  };

  const logout = async () => {
    const token = localStorage.getItem("token");
    const sessionId = localStorage.getItem("sessionId");

    try {
      await authService.logout(token, sessionId);
    } finally {
      clearSessionArtifacts();
      setUser(null);
    }
  };

  const logoutAll = async () => {
    await authService.logoutAll();
    localStorage.clear();
    setUser(null);
  };

  const updateUser = (data) => {
    localStorage.setItem("user", JSON.stringify(data));
    setUser(data);
  };

  // Helper functions for role and permission checking
  const getUserRoleSlug = () => {
    if (typeof user?.role === 'string') return user.role;
    return user?.role?.slug || '';
  };

  const isSuperAdmin = () => {
    return getUserRoleSlug() === 'super_admin';
  };

  const isAdmin = () => {
    const roleSlug = getUserRoleSlug();
    return roleSlug === 'super_admin' ||
      roleSlug === 'admin' ||
      roleSlug.includes('_admin') ||
      roleSlug.includes('_manager');
  };

  const isEmployee = () => {
    return getUserRoleSlug().includes('employee');
  };

  const getRoleSlug = () => {
    return getUserRoleSlug();
  };

  const getRoleName = () => {
    return typeof user?.role === 'string' ? user.role : user?.role?.name || '';
  };

  // Get accessible modules based on user role and department
  const getAccessibleModules = () => {
    if (!user) return ['employee'];

    const ALL_MODULES = ['dashboard', 'employee', 'finance', 'sales', 'hrm', 'marketing', 'operations', 'inventory', 'support', 'reports_analytics', 'settings'];

    // Super Admin has access to all modules
    if (getUserRoleSlug() === 'super_admin') {
      return ALL_MODULES;
    }

    // Tenant company owners / admins provisioned with `{ all: true }` unlock company CRM modules
    const filterByPlan = (modules) => {
      const subscription = user.company?.subscription;
      const expiry = subscription?.status === 'trial'
        ? subscription.trialEndsAt
        : subscription?.status === 'active'
          ? subscription.currentPeriodEnd
          : null;
      const expiresAt = expiry ? new Date(expiry) : null;
      if (!user.company || !expiresAt || Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
        return [];
      }

      const fallbackModulesBySlug = {
        starter: ['dashboard', 'employee', 'sales', 'hrm', 'finance'],
        pro: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics'],
        enterprise: ['dashboard', 'employee', 'sales', 'hrm', 'finance', 'operations', 'reports', 'marketing', 'inventory', 'support', 'reports_analytics', 'settings'],
      };
      const normalizedSlug = String(subscription?.planSlug || subscription?.plan?.slug || '').toLowerCase().trim();
      const rawPlanModules = subscription.plan?.allowedModules;
      const planModules = Array.isArray(rawPlanModules) && rawPlanModules.length > 0
        ? rawPlanModules
        : (fallbackModulesBySlug[normalizedSlug] || fallbackModulesBySlug.starter);
      return modules.filter((module) =>
        module === 'employee' ||
        module === 'dashboard' ||
        planModules.includes('all') ||
        planModules.includes(module)
      );
    };

    if (user.modulesAccess?.all === true) {
      return filterByPlan(ALL_MODULES);
    }

    // Start with modules assigned to the role
    // Handle cases where role might be a string (ObjectId) or an object
    const roleModules = (user.role && typeof user.role === 'object' && Array.isArray(user.role.modules))
      ? user.role.modules
      : [];

    const explicitModules = Object.entries(user.modulesAccess || {})
      .filter(([, isGranted]) => isGranted === true)
      .map(([module]) => module);

    if (getUserRoleSlug() === 'admin') {
      return filterByPlan([...new Set(['employee', 'dashboard', ...explicitModules])]);
    }

    const modules = [...new Set([...roleModules, ...explicitModules])];

    // All users have access to employee module (My Profile / My Workspace)
    if (!modules.includes('employee')) {
      modules.push('employee');
    }

    // Add dashboard module for everyone to see their respective dashboard
    if (!modules.includes('dashboard')) {
      modules.push('dashboard');
    }

    // Note: Automatic module injection based on department name is disabled 
    // to prevent showing "Operations" or other specialized modules to 
    // employees who don't have them in their assigned role.

    // We only keep essential department mapping if it's strictly required
    // but the user's role should ideally be the source of truth.
    const dept = user.department;
    if (dept) {
      const d = dept.toUpperCase();
      // Only keep core mappings that are safely "employee-grade"
      if ((d === 'HR' || d === 'HRM') && !modules.includes('hrm')) {
        // Only give HRM core access, specialized sub-modules should be role-gated
      }
    }

    return filterByPlan(modules);
  };

  // Check if user can access a specific module
  const canAccessModule = (module) => {


    if (!user) return false;

    // Super Admin can access all modules
    if (getUserRoleSlug() === 'super_admin') {
      return true;
    }

    // Check if module is in user's accessible modules
    const accessibleModules = getAccessibleModules();
    return accessibleModules.includes(module);
  };

  // Check if user has "Admin" level access to a module
  // Returns true if Super Admin OR if Admin with that module assigned
  const hasFullModuleAccess = (module) => {
    if (!user) return false;
    if (!canAccessModule(module)) return false;

    // Super Admin has full access to everything
    if (getUserRoleSlug() === 'super_admin') return true;

    // Check if user is an Admin
    const roleSlug = getUserRoleSlug();
    const isActuallyAdmin = roleSlug === 'admin' || roleSlug.includes('_admin');

    // Check if module is assigned to this Admin
    const roleModules = (user.role && typeof user.role === 'object' && Array.isArray(user.role.modules))
      ? user.role.modules
      : [];

    if (roleSlug === 'admin') return user.modulesAccess?.all === true || user.modulesAccess?.[module] === true;
    return isActuallyAdmin && roleModules.includes(module);
  };

  // Legacy hasModuleAccess for backward compatibility
  const hasModuleAccess = (module) => {
    return canAccessModule(module);
  };

  // Granular Action & Sub-Function Permission Check (matches backend resolveEffectivePermission)
  const canDo = (moduleName, action, fnKey = null) => {
    if (!user) return false;
    if (getUserRoleSlug() === 'super_admin') return true;
    if (moduleName && !canAccessModule(moduleName)) return false;

    const overrides = user.permissionOverrides || {};
    const rolePerms = (user.role && typeof user.role === 'object' && user.role.permissions) || {};

    if (fnKey && typeof overrides?.functions?.[fnKey] === 'boolean') {
      return overrides.functions[fnKey];
    }
    if (moduleName && action && typeof overrides?.permissions?.[moduleName]?.[action] === 'boolean') {
      return overrides.permissions[moduleName][action];
    }
    if (fnKey && typeof rolePerms?._functions?.[fnKey] === 'boolean') {
      return rolePerms._functions[fnKey];
    }
    if (moduleName && action && typeof rolePerms?.[moduleName]?.[action] === 'boolean') {
      return rolePerms[moduleName][action];
    }
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        login,
        signupWorkspace,
        acceptInvite,
        logout,
        logoutAll,
        updateUser,
        loading,
        isAuthenticated: !!user,
        isSuperAdmin: isSuperAdmin(),
        isAdmin: isAdmin(),
        isEmployee: isEmployee(),
        roleSlug: getRoleSlug(),
        roleName: getRoleName(),
        getAccessibleModules,
        canAccessModule,
        hasFullModuleAccess,
        hasModuleAccess, // Legacy support
        canDo,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
