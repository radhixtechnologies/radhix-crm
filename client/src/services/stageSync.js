import { useSyncExternalStore } from 'react';
import { createQueue } from '../utils/stageQueue.mjs';
import api from './api';

export const stages = createQueue({
  storage: {
    getItem: key => sessionStorage.getItem(key),
    setItem: (key, value) => sessionStorage.setItem(key, value),
    removeItem: key => sessionStorage.removeItem(key),
  },
  session: () => localStorage.getItem('sessionId'),
  online: () => navigator.onLine,
  send: (row, sessionId) => api.put('/sales/leads/' + row.id + '/status', {
    status: row.to, previousStatus: row.from, expectedUpdate: row.version, expectedSession: sessionId,
  }, { timeout: 15000 }),
  changed: () => window.dispatchEvent(new Event('lead-stages-refreshed')),
});
export const useStages = () => useSyncExternalStore(stages.subscribe, stages.snapshot);