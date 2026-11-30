import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiBell, FiCheck, FiCheckCircle, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import { notificationService } from '../../services/notificationService';

const NotificationsPage = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await notificationService.getNotifications({ limit: 100 });
      if (res.data?.success) {
        setNotifications(res.data.data?.notifications || []);
        setUnreadCount(res.data.data?.unreadCount || 0);
      }
    } catch (err) {
      console.error('Error loading notifications:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id) => {
    try {
      await notificationService.markAsRead(id);
      await loadNotifications();
    } catch (err) {
      console.error('Error marking notification read:', err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationService.markAllAsRead();
      await loadNotifications();
    } catch (err) {
      console.error('Error marking all notifications read:', err);
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    try {
      await notificationService.deleteNotification(id);
      await loadNotifications();
    } catch (err) {
      console.error('Error deleting notification:', err);
    }
  };

  const handleClearAll = async () => {
    if (!window.confirm('Clear all notifications?')) return;
    try {
      await notificationService.deleteAllNotifications();
      await loadNotifications();
    } catch (err) {
      console.error('Error clearing notifications:', err);
    }
  };

  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div style={{ padding: '24px', maxWidth: '960px', margin: '0 auto' }}>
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
          <h1 style={{ margin: '0 0 4px', fontSize: '22px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FiBell color="#2563eb" /> Notification Center
            {unreadCount > 0 && (
              <span style={{ background: '#2563eb', color: '#fff', fontSize: '12px', padding: '2px 9px', borderRadius: '999px' }}>
                {unreadCount} Unread
              </span>
            )}
          </h1>
          <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
            Follow-up reminders, AI call callbacks, SLA escalations, and WhatsApp replies in one timeline.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadNotifications}>
            <FiRefreshCw /> Refresh
          </button>
          {unreadCount > 0 && (
            <button type="button" className="btn btn-primary btn-sm" onClick={handleMarkAllRead}>
              <FiCheckCircle /> Mark All Read
            </button>
          )}
          {notifications.length > 0 && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearAll} style={{ color: '#dc2626' }}>
              <FiTrash2 /> Clear All
            </button>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
        <button
          type="button"
          className={`btn btn-sm ${filter === 'all' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('all')}
        >
          All ({notifications.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${filter === 'unread' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setFilter('unread')}
        >
          Unread ({unreadCount})
        </button>
      </div>

      <div
        style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '14px',
          overflow: 'hidden',
        }}
      >
        {loading ? (
          <div style={{ padding: '28px', textAlign: 'center', color: '#64748b' }}>Loading notifications...</div>
        ) : visible.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
            <FiBell size={32} style={{ marginBottom: '8px', opacity: 0.5 }} />
            <div>No notifications in this view.</div>
          </div>
        ) : (
          visible.map((item) => (
            <div
              key={item._id}
              onClick={() => {
                if (!item.isRead) handleMarkRead(item._id);
                if (item.actionUrl) navigate(item.actionUrl);
              }}
              style={{
                padding: '14px 18px',
                borderBottom: '1px solid #f1f5f9',
                background: item.isRead ? '#ffffff' : '#eff6ff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                cursor: item.actionUrl ? 'pointer' : 'default',
              }}
            >
              <div>
                <div style={{ fontWeight: item.isRead ? 600 : 700, fontSize: '14px', color: '#0f172a' }}>
                  {item.title}
                </div>
                <div style={{ fontSize: '13px', color: '#475569', marginTop: '3px' }}>{item.message}</div>
                <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '4px' }}>
                  {new Date(item.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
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
