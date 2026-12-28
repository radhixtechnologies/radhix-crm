import { useEffect, useState } from 'react';
import { FiX, FiVolume2 } from 'react-icons/fi';
import api from '../../services/api';

const COLORS = {
  info: { bg: '#eff6ff', border: '#bfdbfe', text: '#1e3a8a' },
  success: { bg: '#ecfdf5', border: '#a7f3d0', text: '#065f46' },
  warning: { bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  urgent: { bg: '#fef2f2', border: '#fecaca', text: '#991b1b' },
};

export default function PlatformBroadcastBanner() {
  const [broadcast, setBroadcast] = useState(null);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('radhix_dismissed_broadcast') || '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    let active = true;
    api.get('/platform-admin/active-state')
      .then((res) => {
        if (!active) return;
        const first = (res.data?.data?.broadcasts || [])[0] || null;
        if (first && first._id !== dismissed) setBroadcast(first);
      })
      .catch(() => {
        // Silent fallback so broadcasts never block normal workspace rendering
      });
    return () => {
      active = false;
    };
  }, [dismissed]);

  if (!broadcast || broadcast._id === dismissed) return null;
  const palette = COLORS[broadcast.severity] || COLORS.info;

  const dismiss = () => {
    setDismissed(broadcast._id);
    try {
      sessionStorage.setItem('radhix_dismissed_broadcast', broadcast._id);
    } catch {
      // ignore storage quota errors
    }
  };

  return (
    <div
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '9px 16px',
        margin: '0 0 10px',
        background: palette.bg,
        borderBottom: `1px solid ${palette.border}`,
        color: palette.text,
        fontSize: 13,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 200 }}>
        <FiVolume2 />
        <span>
          <strong>{broadcast.title}:</strong> {broadcast.message}
        </span>
        {broadcast.ctaLabel && broadcast.ctaUrl && /^(\/|https?:\/\/)/i.test(broadcast.ctaUrl) && (
          <a href={broadcast.ctaUrl} style={{ color: palette.text, fontWeight: 700, textDecoration: 'underline', marginLeft: 4 }}>
            {broadcast.ctaLabel}
          </a>
        )}
      </div>
      <button type="button" onClick={dismiss} aria-label="Dismiss announcement" style={{ background: 'none', border: 'none', color: palette.text, cursor: 'pointer', padding: 4 }}>
        <FiX size={16} />
      </button>
    </div>
  );
}
