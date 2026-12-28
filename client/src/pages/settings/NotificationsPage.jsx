import { useLanguage } from '../../utils/language';
import { useRef } from 'react';
import BrowserAlerts from '../../components/common/BrowserAlerts';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBell, FiCheck, FiCheckCircle, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { notificationService } from '../../services/notificationService';
import { toast } from '../../utils/toast';

const NotificationsPage = () => {
  const { t, lang } = useLanguage();
  const request = useRef(0);
  const [error, setError] = useState('');
  const [total, setTotal] = useState(0);
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    const id = ++request.current;
    setError('');
    try {
      setLoading(true);
      const res = await notificationService.getNotifications({ limit: 100, unread: filter === 'unread' });
      if (id !== request.current) return;
      if (res.data?.success) {
        setNotifications(res.data.data || []);
        setTotal(res.data.total ?? res.data.data.length);
        setUnreadCount(res.data.unreadCount || 0);
        window.dispatchEvent(new CustomEvent('notification-count', { detail: res.data.unreadCount || 0 }));
      }
    } catch (err) {
      if (id === request.current) setError(err.response?.data?.message || 'Notifications unavailable. Please retry.');
    } finally {
      if (id === request.current) setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    loadNotifications();
    window.addEventListener('notifications-changed', loadNotifications);
    return () => {
      request.current += 1;
      window.removeEventListener('notifications-changed', loadNotifications);
    };
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      const result = await notificationService.markAsRead(id);
      if (result.queued) {
        setNotifications(old => old.map(item => item._id === id ? { ...item, isRead: true } : item));
        setUnreadCount(count => Math.max(0, count - 1));
        return;
      }
      await loadNotifications();
    } catch (err) {
      console.error('Error marking notification read:', err);
      toast.error(err?.response?.data?.message || 'Failed to mark notification read.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      await loadNotifications();
    } catch (err) {
      console.error('Error marking all notifications read:', err);
      toast.error(err?.response?.data?.message || 'Failed to mark all as read.');
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await notificationService.deleteNotification(id);
      await loadNotifications();
    } catch (err) {
      console.error('Error deleting notification:', err);
      toast.error(err?.response?.data?.message || 'Failed to delete notification.');
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all notifications?')) return;
    try {
      await notificationService.deleteAllNotifications();
      await loadNotifications();
    } catch (err) {
      console.error('Error clearing notifications:', err);
      toast.error(err?.response?.data?.message || 'Failed to clear notifications.');
    }
  };

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div style={{ padding: 'clamp(12px,3vw,24px)', maxWidth: '960px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700, color: 'var(--ws-ink)', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            <FiBell color="#2563eb" /> {t('Notification Center')}
            {unreadCount > 0 && (
              <span style={{ background: '#2563eb', color: '#fff', fontSize: '12px', padding: '2px 9px', borderRadius: '999px' }}>
                {unreadCount} {t('Unread')}
              </span>
            )}
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--ws-muted)' }}>
            Follow-up reminders, AI call callbacks, SLA escalations, and WhatsApp replies in one timeline.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <BrowserAlerts />
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadNotifications}>
            <FiRefreshCw /> {t('Refresh')}
          </button>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleMarkAllRead}>
              <FiCheckCircle /> {t('Mark all as read')}
            </button>
          )}
          {notifications.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearAll} style={{ color: '#dc2626' }}>
              <FiTrash2 /> {t('Clear All')}
            </button>
          )}
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      {(filter === 'unread' ? unreadCount : total) > 100 && <p>Showing the latest 100 matching notifications.</p>}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
        <button
          type="button"
          className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('all')}
        >
          {t('All')} ({total})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${filter === 'unread' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('unread')}
        >
          {t('Unread')} ({unreadCount})
        </button>
      </div>

      <div
        style={{
          background: 'var(--ws-panel)',
          border: '1px solid var(--ws-rule)',
          borderRadius: '14px',
          overflow: 'hidden',
        }}
      >
        {loading ? (
          <div style={{ padding: '28px', textAlign: 'center', color: 'var(--ws-muted)' }}>Loading notifications...</div>
        ) : visible.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--ws-muted)' }}>
            <FiBell size={32} style={{ marginBottom: '8px', opacity: 0.5 }} />
            <div>{t('No notifications in this view.')}</div>
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item._id}
              onClick={() => {
                if (!item.isRead) handleMarkRead(item._id);
                if (item.actionUrl && navigator.onLine) navigate(item.actionUrl);
              }}
              style={{
                padding: '14px', flexWrap: 'wrap', overflowWrap: 'anywhere',
                borderBottom: '1px solid var(--ws-rule)',
                background: item.isRead ? 'var(--ws-panel)' : 'var(--ws-tint)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                cursor: item.actionUrl ? 'pointer' : 'default',
              }}
            >
              <div style={{ flex: '1 1 190px', minWidth: 0 }}>
                <div style={{ fontWeight: item.isRead ? 600 : 700, fontSize: '14px', color: 'var(--ws-ink)' }}>
                  {item.title}
                </div>
                <div style={{ fontSize: '13px', color: 'var(--ws-muted)', marginTop: '3px' }}>{item.message}</div>
                <div style={{ fontSize: '11.5px', color: 'var(--ws-muted)', marginTop: '4px' }}>
                  {new Date(item.createdAt).toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                {!item.isRead && (
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMarkRead(item._id);
                    }}
                    title="Mark as read"
                  >
                    <FiCheck />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={(e) => handleDelete(item._id, e)}
                  title="Delete notification"
                  style={{ color: '#dc2626' }}
                >
                  <FiTrash2 />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default NotificationsPage;
