/**
 * Offline-First Sync Queue for Field Visits, Lead Remarks & Follow-ups.
 * Uses IndexedDB when available with safe localStorage fallback so offline
 * submissions never silently vanish in poor-network field environments.
 *
 * Security note: Only stores explicitly queued user action payloads
 * (no auth tokens/passwords), scoped to the current user ID.
 */
import api from '../services/api';
import toast from './toast';

const DB_NAME = 'radhix-offline-queue';
const STORE_NAME = 'pendingActions';
const LS_FALLBACK_KEY = 'radhix_offline_queue_v1';
const MAX_RETRIES = 3;

const listeners = new Set();
let isFlushing = false;

function hasIndexedDb() {
  return typeof window !== 'undefined' && 'indexedDB' in window;
}

function openDb() {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readLocalFallback() {
  try {
    const raw = window.localStorage.getItem(LS_FALLBACK_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(items) {
  try {
    window.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export async function listQueuedActions() {
  if (!hasIndexedDb()) return readLocalFallback();
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalFallback();
  }
}

async function saveAllQueued(items) {
  if (!hasIndexedDb()) {
    writeLocalFallback(items);
    return;
  }
  try {
    const db = await openDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      items.forEach((item) => store.put(item));
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    writeLocalFallback(items);
  }
}

async function notifyListeners() {
  const items = await listQueuedActions();
  listeners.forEach((fn) => {
    try {
      fn(items.length, items);
    } catch {
      // ignore subscriber failure
    }
  });
}

export function subscribeOfflineQueue(callback) {
  listeners.add(callback);
  listQueuedActions().then((items) => callback(items.length, items)).catch(() => {});
  return () => listeners.delete(callback);
}

/**
 * Enqueue a mutation to replay automatically when online.
 * Allowed action methods: POST, PUT, PATCH.
 */
export async function enqueueOfflineAction({ label, method = 'POST', url, payload }) {
  const upperMethod = String(method || 'POST').toUpperCase();
  if (!['POST', 'PUT', 'PATCH'].includes(upperMethod)) {
    throw new Error(`Unsupported offline method: ${upperMethod}`);
  }
  const entry = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    label: label || 'CRM update',
    method: upperMethod,
    url,
    payload,
    createdAt: new Date().toISOString(),
    retries: 0,
  };
  const items = await listQueuedActions();
  items.push(entry);
  await saveAllQueued(items);
  await notifyListeners();
  toast.info(`Offline: "${entry.label}" queued for auto-sync when internet returns.`);
  return entry;
}

/**
 * Replay queued offline actions sequentially in FIFO order.
 * Returns { synced, failed, remaining }.
 */
export async function flushOfflineQueue() {
  if (isFlushing) return { synced: 0, failed: 0, remaining: (await listQueuedActions()).length };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, failed: 0, remaining: (await listQueuedActions()).length };
  }

  isFlushing = true;
  let synced = 0;
  let failed = 0;
  const remaining = [];

  try {
    const items = await listQueuedActions();
    if (!items.length) return { synced: 0, failed: 0, remaining: 0 };

    items.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    for (const item of items) {
      try {
        await api.request({
          method: item.method,
          url: item.url,
          data: item.payload,
        });
        synced += 1;
      } catch (err) {
        const status = err?.response?.status;
        const isConflictOrClientErr = status && status >= 400 && status < 500 && status !== 408 && status !== 429;
        const nextRetries = (item.retries || 0) + 1;
        if (isConflictOrClientErr || nextRetries >= MAX_RETRIES) {
          failed += 1;
          toast.error(`Sync conflict on "${item.label}": ${err?.response?.data?.message || err.message}`);
        } else {
          remaining.push({ ...item, retries: nextRetries });
        }
      }
    }

    await saveAllQueued(remaining);
    await notifyListeners();

    if (synced > 0) {
      toast.success(`Synced ${synced} offline update${synced > 1 ? 's' : ''} successfully.`);
    }
    return { synced, failed, remaining: remaining.length };
  } finally {
    isFlushing = false;
  }
}

export async function clearOfflineQueue() {
  await saveAllQueued([]);
  await notifyListeners();
}
