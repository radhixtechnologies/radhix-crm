import api from './api';

const key = 'crm:notification-reads:v1';
let sending = false;
const owner = () => localStorage.getItem('sessionId');
function saved() {
  try {
    const value = JSON.parse(sessionStorage.getItem(key));
    if (owner() && value?.session === owner() && Array.isArray(value.ids)) return value.ids;
  } catch { /* unavailable */ }
  return [];
}
function store(ids) {
  if (ids.length) sessionStorage.setItem(key, JSON.stringify({ session: owner(), ids }));
  else sessionStorage.removeItem(key);
  window.dispatchEvent(new Event('read-queue'));
}
export const pendingCount = () => saved().length;

export async function markRead(id) {
  const session = owner();
  if (navigator.onLine) {
    try {
      return await api.put('/notifications/' + id + '/read');
    } catch (error) {
      if (error.response) throw error;
    }
  }
  if (!session || session !== owner() || !/^[a-f0-9]{24}$/i.test(id)) throw new Error('Unable to queue');
  const ids = new Set(saved());
  ids.add(id);
  if (ids.size > 100) throw new Error('Queue full');
  store([...ids]);
  return { queued: true };
}

export async function syncReads() {
  const ids = saved();
  const session = owner();
  if (!navigator.onLine || sending || !ids.length) return;
  sending = true;
  try {
    await api.put('/notifications/read-pending', { ids, session }, { timeout: 12000 });
    if (session !== owner()) return;
    store(saved().filter(id => !ids.includes(id)));
    window.dispatchEvent(new Event('notifications-changed'));
  } catch { /* Keep the queue for the next connection. */ }
  finally { sending = false; }
}

export function watchReads(update) {
  window.addEventListener('read-queue', update);
  return () => window.removeEventListener('read-queue', update);
}
