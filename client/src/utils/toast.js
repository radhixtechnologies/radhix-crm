const EVENT_NAME = 'radhix:toast';

const dispatch = (type, message, title = '', duration = 4000) => {
  if (!message || typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(EVENT_NAME, {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        message: String(message),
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
