import { useEffect, useState } from 'react';
import { FiCheckCircle, FiAlertCircle, FiAlertTriangle, FiInfo, FiX } from 'react-icons/fi';
import './ToastHost.css';

const ICONS = {
  success: FiCheckCircle,
  error: FiAlertCircle,
  warning: FiAlertTriangle,
  info: FiInfo,
};

const ToastHost = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const handleToast = (event) => {
      const detail = event?.detail;
      if (!detail?.message) return;
      setItems((prev) => [...prev.slice(-3), detail]);
      const timeoutMs = Number(detail.duration) || 4000;
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== detail.id));
      }, timeoutMs);
    };

    window.addEventListener('radhix:toast', handleToast);
    return () => window.removeEventListener('radhix:toast', handleToast);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="saas-toast-stack" role="region" aria-label="Notifications">
      {items.map((item) => {
        const Icon = ICONS[item.type] || FiInfo;
        return (
          <div key={item.id} className={`saas-toast-card toast-${item.type || 'info'}`} role="status">
            <span className="saas-toast-icon">
              <Icon size={18} />
            </span>
            <div className="saas-toast-body">
              {item.title && <strong>{item.title}</strong>}
              <p>{item.message}</p>
            </div>
            <button
              type="button"
              className="saas-toast-close"
              onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
              aria-label="Close notification"
            >
              <FiX size={15} />
            </button>
          </div>
        );
      })}
    </div>
  );
};

export default ToastHost;
