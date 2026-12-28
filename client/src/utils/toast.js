const EVENT_NAME = 'radhix:toast';
const recentToasts = new Map();
const DEDUPE_MS = 3500;

const dispatch = (type, message, title = '', duration = 4000) => {
  if (!message || typeof window === 'undefined') return;
  const text = String(message);
  const key = `${type}:${text}`;
  const now = Date.now();
  const lastAt = recentToasts.get(key) || 0;
  if (now - lastAt < DEDUPE_MS) return;
  recentToasts.set(key, now);
  if (recentToasts.size > 40) {
    for (const [k, t] of recentToasts.entries()) {
      if (now - t > DEDUPE_MS) recentToasts.delete(k);
    }
  }
  window.dispatchEvent(
    new CustomEvent(EVENT_NAME, {
      detail: {
        id: `${now}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        message: text,
        duration,
      },
    })
  );
};

export const toast = {
  success: (message, title = 'Success', duration = 3800) => dispatch('success', message, title, duration),
  error: (message, title = 'Error', duration = 5000) => dispatch('error', message, title, duration),
  warning: (message, title = 'Notice', duration = 4500) => dispatch('warning', message, title, duration),
  info: (message, title = 'Info', duration = 3800) => dispatch('info', message, title, duration),
};

export default toast;
