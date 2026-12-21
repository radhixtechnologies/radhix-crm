import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiRadio, FiVolume2, FiVolumeX, FiDownload, FiX, FiArrowRight } from 'react-icons/fi';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import './LiveEventCenter.css';

const playSoftChime = () => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
  } catch {
    // Ignore audio autoplay blocks gracefully
  }
};

const EVENT_LABELS = {
  'lead.created': { badge: 'New Lead', color: '#4f46e5' },
  'lead.reinquiry': { badge: 'Re-Inquiry', color: '#d97706' },
  'fieldvisit.checkedin': { badge: 'Field Check-In', color: '#059669' },
  'fieldvisit.checkedout': { badge: 'Visit Completed', color: '#0284c7' },
  'pos.order': { badge: 'POS Sale', color: '#0d9488' },
  'clinic.token': { badge: 'OPD Token', color: '#dc2626' },
  'payment.reminder': { badge: 'Recovery Alert', color: '#7c3aed' },
};

export default function LiveEventCenter() {
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const [connected, setConnected] = useState(false);
  const [muted, setMuted] = useState(() => localStorage.getItem('radhix_live_muted') === '1');
  const [alerts, setAlerts] = useState([]);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installDismissed, setInstallDismissed] = useState(
    () => sessionStorage.getItem('radhix_pwa_dismissed') === '1'
  );
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const pushAlert = useCallback((eventName, raw) => {
    let data = {};
    try {
      data = JSON.parse(raw || '{}');
    } catch {
      return;
    }
    const meta = EVENT_LABELS[eventName] || { badge: 'Live Update', color: '#4f46e5' };
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const title = data.title || data.name || data.summary || `${meta.badge} received`;
    const subtitle = data.subtitle || (data.source ? `Source: ${data.source}` : data.message || '');
    const actionUrl = data.actionUrl || '';

    setAlerts((prev) => [{ id, meta, title, subtitle, actionUrl }, ...prev].slice(0, 3));
    if (!mutedRef.current) playSoftChime();

    setTimeout(() => {
      setAlerts((prev) => prev.filter((item) => item.id !== id));
    }, 6500);
  }, []);

  // PWA install prompt listener
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Real-time SSE connection via short-lived opaque ticket
  useEffect(() => {
    if (!isAuthenticated || !user?._id) return undefined;
    let source = null;
    let cancelled = false;
    let retryTimer = null;

    const connect = async () => {
      try {
        const res = await api.post('/realtime/ticket');
        if (cancelled) return;
        const ticket = res?.data?.ticket;
        if (!ticket) return;
        const base = (api.defaults.baseURL || '/api').replace(/\/$/, '');
        source = new EventSource(`${base}/realtime/stream?ticket=${encodeURIComponent(ticket)}`);

        source.addEventListener('connected', () => {
          if (!cancelled) setConnected(true);
        });

        Object.keys(EVENT_LABELS).forEach((eventName) => {
          source.addEventListener(eventName, (ev) => pushAlert(eventName, ev.data));
        });

        source.onerror = () => {
          if (cancelled) return;
          setConnected(false);
          try {
            source.close();
          } catch {
            // noop
          }
          retryTimer = setTimeout(connect, 15000);
        };
      } catch {
        setConnected(false);
        if (!cancelled) {
          retryTimer = setTimeout(connect, 25000);
        }
      }
    };

    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (source) {
        try {
          source.close();
        } catch {
          // noop
        }
      }
      setConnected(false);
    };
  }, [isAuthenticated, user?._id, pushAlert]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      localStorage.setItem('radhix_live_muted', next ? '1' : '0');
      return next;
    });
  };

  const handleInstall = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    try {
      await installPrompt.userChoice;
    } catch {
      // noop
    }
    setInstallPrompt(null);
  };

  const dismissInstall = () => {
    sessionStorage.setItem('radhix_pwa_dismissed', '1');
    setInstallDismissed(true);
  };

  return (
    <>
      {installPrompt && !installDismissed && (
        <div className="pwa-install-banner" role="region" aria-label="Install app">
          <div className="pwa-install-text">
            <strong>Install Radhix CRM App</strong>
            <span>Fast mobile access &amp; home screen launcher</span>
          </div>
          <div className="pwa-install-actions">
            <button type="button" className="pwa-install-btn" onClick={handleInstall}>
              <FiDownload /> Install
            </button>
            <button type="button" className="pwa-dismiss-btn" onClick={dismissInstall} aria-label="Dismiss">
              <FiX />
            </button>
          </div>
        </div>
      )}

      {alerts.length > 0 && (
        <div className="live-toast-stack" aria-live="polite">
          {alerts.map((alert) => (
            <div key={alert.id} className="live-toast-card" style={{ borderLeftColor: alert.meta.color }}>
              <div className="live-toast-head">
                <span className="live-toast-badge" style={{ background: `${alert.meta.color}18`, color: alert.meta.color }}>
                  <FiRadio /> {alert.meta.badge}
                </span>
                <div className="live-toast-tools">
                  <button type="button" onClick={toggleMute} title={muted ? 'Unmute alerts' : 'Mute alerts'}>
                    {muted ? <FiVolumeX /> : <FiVolume2 />}
                  </button>
                  <button type="button" onClick={() => setAlerts((p) => p.filter((x) => x.id !== alert.id))} aria-label="Close">
                    <FiX />
                  </button>
                </div>
              </div>
              <div className="live-toast-title">{alert.title}</div>
              {alert.subtitle && <div className="live-toast-sub">{alert.subtitle}</div>}
              {alert.actionUrl && (
                <button
                  type="button"
                  className="live-toast-link"
                  onClick={() => {
                    navigate(alert.actionUrl);
                    setAlerts((p) => p.filter((x) => x.id !== alert.id));
                  }}
                >
                  Open <FiArrowRight />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {isAuthenticated && connected && (
        <button
          type="button"
          className="live-status-pill"
          onClick={toggleMute}
          title={muted ? 'Live stream active (muted) — click to unmute' : 'Live real-time alerts active — click to mute'}
        >
          <span className="live-dot" />
          <span className="live-pill-label">Live</span>
          {muted ? <FiVolumeX size={12} /> : <FiVolume2 size={12} />}
        </button>
      )}
    </>
  );
}
