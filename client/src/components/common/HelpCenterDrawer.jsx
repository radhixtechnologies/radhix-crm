import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  FiX,
  FiCommand,
  FiZap,
  FiCreditCard,
  FiKey,
  FiLayers,
  FiUsers,
  FiCalendar,
  FiActivity,
  FiLifeBuoy,
  FiMail,
  FiChevronRight,
} from 'react-icons/fi';
import { useAuth } from '../../context/AuthContext';
import './HelpCenterDrawer.css';

const HelpCenterDrawer = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { isAdmin, isSuperAdmin } = useAuth();

  if (!isOpen) return null;

  const go = (path) => {
    onClose();
    navigate(path);
  };

  const quickLinks = [
    { label: 'Leads Pipeline', desc: 'Manage inquiries & deal stages', path: '/sales/leads', icon: FiUsers },
    { label: 'Daily Sales Activity', desc: 'Track calls, remarks & rep output', path: '/sales/daily-activity', icon: FiActivity },
    { label: 'Team Calendar', desc: 'Schedule calls, meetings & tasks', path: '/calendar', icon: FiCalendar },
    ...(isAdmin || isSuperAdmin
      ? [
          { label: 'Plans, Quotas & Billing', desc: 'Upgrade plan or download GST PDF', path: '/subscription', icon: FiCreditCard },
          { label: 'SMTP, API Keys & Export', desc: 'Custom domain email & webhooks', path: '/settings/integrations', icon: FiKey },
          { label: 'White-Label Branding', desc: 'Logo, colors & invoice stamp', path: '/settings/branding', icon: FiLayers },
        ]
      : []),
  ];

  return createPortal(
    <div className="saas-help-backdrop" onClick={onClose} role="presentation">
      <aside
        className="saas-help-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="CRM Help and Shortcuts"
      >
        <div className="saas-help-head">
          <div>
            <span className="saas-help-kicker">RESOURCE CENTER</span>
            <h3>Quick Help &amp; Workspace Guide</h3>
          </div>
          <button type="button" className="saas-help-close" onClick={onClose} aria-label="Close help drawer">
            <FiX size={19} />
          </button>
        </div>

        <div className="saas-help-body">
          <div className="saas-help-section">
            <h4><FiCommand /> Power Shortcuts</h4>
            <div className="saas-shortcut-list">
              <div className="saas-shortcut-row">
                <span>Spotlight Global Search</span>
                <kbd>Ctrl + K</kbd>
              </div>
              <div className="saas-shortcut-row">
                <span>Toggle Navigation Sidebar</span>
                <kbd>Ctrl + B</kbd>
              </div>
              <div className="saas-shortcut-row">
                <span>Dismiss Search Overlay</span>
                <kbd>Esc</kbd>
              </div>
            </div>
          </div>

          <div className="saas-help-section">
            <h4><FiZap /> Jump to Key Workspaces</h4>
            <div className="saas-quickjump-list">
              {quickLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.path}
                    type="button"
                    className="saas-quickjump-item"
                    onClick={() => go(item.path)}
                  >
                    <span className="qj-icon"><Icon size={16} /></span>
                    <span className="qj-copy">
                      <strong>{item.label}</strong>
                      <small>{item.desc}</small>
                    </span>
                    <FiChevronRight className="qj-arrow" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="saas-help-support-card">
            <div className="support-top">
              <FiLifeBuoy size={20} />
              <div>
                <strong>Need Assistance?</strong>
                <p>Raise a support ticket directly inside your CRM or reach our onboarding desk.</p>
              </div>
            </div>
            <div className="support-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => go('/support')}>
                Open Support Desk
              </button>
              <a href="mailto:support@radhix.com" className="btn btn-secondary btn-sm">
                <FiMail /> support@radhix.com
              </a>
            </div>
          </div>
        </div>
      </aside>
    </div>,
    document.body
  );
};

export default HelpCenterDrawer;
