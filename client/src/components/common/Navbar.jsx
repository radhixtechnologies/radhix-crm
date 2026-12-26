import { useLanguage, setLanguage } from '../../utils/language';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSidebar } from '../../context/SidebarContext';
import { useIndustrySuite } from '../../context/IndustrySuiteContext';
import { FiMessageCircle, FiSearch, FiBell, FiUser, FiLogOut, FiMenu, FiX, FiLock, FiStar, FiGlobe, FiCreditCard, FiLayers, FiHelpCircle, FiKey, FiZap } from 'react-icons/fi';
import { getInitials } from '../../utils/format';
import ThemeToggle from './ThemeToggle';
import NotificationDropdown from './NotificationDropdown';
import { notificationService } from '../../services/notificationService';
import GlobalSearch from './GlobalSearch';
import IndustrySuiteSwitcher from './IndustrySuiteSwitcher';
import HelpCenterDrawer from './HelpCenterDrawer';
import '../../styles/dashboard.css';
import './Header.css';

function ChatNotice({ userId, companyId }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(false);
  const key = 'chat:last:' + companyId + ':' + userId;
  useEffect(() => {
    let current = true;
    let pending = false;
    const update = async () => {
      if (document.hidden || pending || !navigator.onLine) return;
      pending = true;
      try {
        const { data } = await api.get('/team-chat', { params: { latest: 1 } });
        if (!current) return;
        const latest = data.data?._id;
        const viewed = localStorage.getItem(key);
        if (!viewed) localStorage.setItem(key, latest || 'empty');
        setUnread(Boolean(latest && viewed && viewed !== latest));
      } catch { /* Optional indicator can retry on next refresh. */ }
      finally { pending = false; }
    };
    if (pathname === '/team-chat') return;
    update();
    const timer = setInterval(update, 15000);
    document.addEventListener('visibilitychange', update);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [key, pathname]);
  if (!unread || pathname === '/team-chat') return null;
  return <button type="button" className="navbar-action-btn" title="New team messages"
    aria-label="New team messages" onClick={() => navigate('/team-chat')}>
    <FiMessageCircle /><span className="notification-badge">!</span>
  </button>;
}

const Navbar = () => {
  const { t, lang } = useLanguage();
  const { user, logout, isSuperAdmin, hasModuleAccess, roleSlug } = useAuth();
  const { isOpen, toggleSidebar } = useSidebar();
  const { currentSuite } = useIndustrySuite();
  const canShowSuiteSwitcher = isSuperAdmin || (hasModuleAccess('sales') && Boolean(currentSuite));
  const canManageCompanyAdmin = isSuperAdmin || roleSlug === 'admin';
  const navigate = useNavigate();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  // Track viewport for responsive behavior
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [, setIsTablet] = useState(window.innerWidth >= 768 && window.innerWidth < 1024);
  const userMenuRef = useRef(null);

  const impersonationData = (() => {
    try {
      const saved = localStorage.getItem('radhix_impersonation_backup');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  })();

  const handleExitImpersonate = async () => {
    try {
      const backup = localStorage.getItem('radhix_impersonation_backup');
      if (backup) {
        const parsed = JSON.parse(backup);
        try {
          const api = (await import('../../services/api')).default;
          await api.post('/auth/logout').catch(() => {});
        } catch {
          // Best-effort revoke impersonation session
        }
        localStorage.setItem('token', parsed.token);
        if (parsed.sessionId) {
          localStorage.setItem('sessionId', parsed.sessionId);
        } else {
          localStorage.removeItem('sessionId');
        }
        localStorage.setItem('user', JSON.stringify(parsed.user));
        localStorage.removeItem('radhix_impersonation_backup');
        localStorage.setItem('radhix_active_industry_suite', 'all');
        window.location.href = '/subscription';
      }
    } catch (e) {
      console.error('Error exiting impersonation:', e);
      localStorage.clear();
      window.location.href = '/login';
    }
  };

  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      setIsMobile(width < 768);
      setIsTablet(width >= 768 && width < 1024);
    };

    window.addEventListener('resize', handleResize);
    // Check on mount
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target)) {
        setUserMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    // Fetch unread count on mount and periodically
    const fetchUnreadCount = async () => {
      try {
        const response = await notificationService.getUnreadCount();
        if (response.data.success) {
          setUnreadCount(response.data.count);
        }
      } catch (error) {
        console.error('Error fetching unread count:', error);
      }
    };

    fetchUnreadCount();
    const update = event => setUnreadCount(event.detail);
    window.addEventListener('notification-count', update);
    window.addEventListener('notifications-changed', fetchUnreadCount);
    const interval = setInterval(fetchUnreadCount, 30000); // Poll every 30 seconds
    return () => {
      clearInterval(interval);
      window.removeEventListener('notification-count', update);
      window.removeEventListener('notifications-changed', fetchUnreadCount);
    };
  }, []);

  // Keyboard shortcut for spotlight command palette (Ctrl+K) & sidebar toggle (Ctrl+B)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('open-command-palette'));
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
      // Close mobile search on Escape
      if (e.key === 'Escape' && mobileSearchOpen) {
        setMobileSearchOpen(false);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileSearchOpen, toggleSidebar]);

  return (
    <nav className="navbar">
      <div className="navbar-left">
        <button
          type="button"
          className="navbar-action-btn navbar-menu-toggle-btn"
          onClick={() => toggleSidebar()}
          aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
          title={isOpen ? 'Collapse sidebar (Ctrl+B)' : 'Expand sidebar (Ctrl+B)'}
        >
          {isOpen ? <FiX /> : <FiMenu />}
        </button>
        <div className="navbar-logo" onClick={() => navigate('/dashboard')}>
          <img
            src="/radhix-logo.png"
            alt="Radhix Technologies"
            style={{ height: 38, width: 'auto', display: 'block' }}
          />
        </div>
        {canShowSuiteSwitcher && (
          <>
            <div className="navbar-divider"></div>
            <IndustrySuiteSwitcher />
          </>
        )}
        {impersonationData && (
          <div className="impersonation-badge-pill" title="You are currently viewing this CRM as this tenant">
            <span className="live-impersonate-dot" />
            <span className="imp-text">
              Viewing as <strong>{user?.name}</strong> ({user?.company?.name || 'Client'})
            </span>
            <button
              type="button"
              className="btn-exit-impersonate"
              onClick={handleExitImpersonate}
              title="Return to Super Admin Account"
            >
              Exit to Super Admin ✕
            </button>
          </div>
        )}
      </div>

      <div className="navbar-center">
        <GlobalSearch />
      </div>

      <div className="navbar-right">
        {!isSuperAdmin && canManageCompanyAdmin && user?.company?.subscription && (() => {
          const sub = user.company.subscription;
          const isTrial = sub.status === 'trial';
          const expiry = isTrial ? (sub.trialEndsAt || sub.currentPeriodEnd) : sub.currentPeriodEnd;
          const daysLeft = expiry ? Math.max(0, Math.ceil((new Date(expiry) - new Date()) / 86400000)) : 0;
          const label = isTrial ? `TRIAL · ${daysLeft}d` : String(sub.planSlug || 'PRO').toUpperCase();
          return (
            <button
              type="button"
              className={`navbar-plan-pill ${isTrial ? 'is-trial' : ''}`}
              onClick={() => navigate('/subscription')}
              title="Manage Subscription & Plan Quotas"
            >
              <FiZap size={12} />
              <span>{label}</span>
            </button>
          );
        })()}
        <div className="navbar-actions">
          {isMobile && (
            <button
              className="navbar-action-btn"
              title="Search (Ctrl + K)"
              onClick={() => window.dispatchEvent(new CustomEvent('open-command-palette'))}
            >
              <FiSearch />
            </button>
          )}
          {hasModuleAccess('employee') && Boolean(user?.company) &&
            <ChatNotice userId={user._id || user.id} companyId={user.company._id || user.company.id || user.company} />}
          <ThemeToggle />
          <div style={{ position: 'relative' }}>
            <button
              className="navbar-action-btn"
              title={t('Notifications')}
              onClick={() => setNotificationOpen(!notificationOpen)}
            >
              <FiBell />
              {unreadCount > 0 && (
                <span className="notification-badge">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <NotificationDropdown
              isOpen={notificationOpen}
              onClose={() => setNotificationOpen(false)}
            />
          </div>
          <button
            type="button"
            className="navbar-action-btn"
            title="Help & Keyboard Shortcuts"
            aria-label="Help and shortcuts"
            onClick={() => setHelpOpen(true)}
          >
            <FiHelpCircle />
          </button>
          <button type="button" className="navbar-action-btn workspace-launch" title="Quick access" aria-label="Quick access" aria-haspopup="dialog" aria-controls="workspace-tools"
            onClick={() => window.dispatchEvent(new CustomEvent('open-quick-access'))}>
            <FiStar />
          </button>
        </div>

        <div className="user-menu" ref={userMenuRef}>
          <button type="button" aria-label="Account menu" aria-expanded={userMenuOpen}
            className="user-avatar"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
          >
            {user?.avatar ? (
              <img src={user.avatar} alt={user.name} />
            ) : (
              getInitials(user?.name || 'U')
            )}
          </button>

          {userMenuOpen && (
            <div className="user-dropdown animate-fade-in">
              <div
                className="user-dropdown-item user-dropdown-profile"
                onClick={() => {
                  navigate('/employees/me');
                  setUserMenuOpen(false);
                }}
              >
                <FiUser />
                <div>
                  <div style={{ fontWeight: 600 }}>{user?.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {user?.email}
                  </div>
                </div>
              </div>
              <label className="user-dropdown-item language-picker">
                <FiGlobe /> Language
                <select aria-label="Language" value={lang} onChange={event => setLanguage(event.target.value)}>
                  <option value="en">English</option><option value="hi">&#2361;&#2367;&#2344;&#2381;&#2342;&#2368;</option>
                </select>
              </label>
              <button type="button" className="user-dropdown-item" onClick={() => { setUserMenuOpen(false); navigate('/notifications'); }}>
                <FiBell /> {t('Notifications')}
              </button>
              {canManageCompanyAdmin && (
                <>
                  <div className="user-dropdown-item" onClick={() => { navigate('/subscription'); setUserMenuOpen(false); }}>
                    <FiCreditCard />
                    Subscription &amp; Plans
                  </div>
                  <div className="user-dropdown-item" onClick={() => { navigate('/settings/branding'); setUserMenuOpen(false); }}>
                    <FiLayers />
                    White-Label &amp; Brand
                  </div>
                  <div className="user-dropdown-item" onClick={() => { navigate('/settings/integrations'); setUserMenuOpen(false); }}>
                    <FiKey />
                    SMTP, API &amp; Backups
                  </div>
                </>
              )}
              {hasModuleAccess('employee') && Boolean(user?.company) && <button type="button" className="user-dropdown-item" onClick={() => { setUserMenuOpen(false); navigate('/team-chat'); }}>
                <FiMessageCircle /> {t('Team chat')}
              </button>}
              <button type="button" className="user-dropdown-item" onClick={() => { setUserMenuOpen(false); navigate('/account/security'); }}>
                <FiLock /> {t('Account security')}
              </button>
              <div className="user-dropdown-item" onClick={() => navigate('/change-password')}>
                <FiLock />
                {t('Change Password')}
              </div>
              <div className="user-dropdown-item" onClick={async () => {
                await logout();
                navigate('/login');
              }}>
                <FiLogOut />
                {t('Logout')}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Search Overlay */}
      {/* Mobile Search Overlay - Portaled to body to fix z-index issues */}
      {mobileSearchOpen && createPortal(
        <div className="mobile-search-overlay" onClick={() => setMobileSearchOpen(false)}>
          <div className="mobile-search-container" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-search-header">
              <GlobalSearch />
              <button
                className="mobile-search-close"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Close search"
              >
                ✕
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
      <HelpCenterDrawer isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </nav>
  );
};

export default Navbar;

