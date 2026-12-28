import { useEffect, useState, useSyncExternalStore } from 'react';
import { flushOfflineQueue, subscribeOfflineQueue } from '../../utils/offlineQueue';

function watchConnection(update) {
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  return () => {
    window.removeEventListener('online', update);
    window.removeEventListener('offline', update);
  };
}

export default function ConnectionStatus() {
  const online = useSyncExternalStore(watchConnection, () => navigator.onLine);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => subscribeOfflineQueue((count) => setQueuedCount(count)), []);

  useEffect(() => {
    if (online && queuedCount > 0 && !syncing) {
      setSyncing(true);
      flushOfflineQueue().finally(() => setSyncing(false));
    }
  }, [online, queuedCount, syncing]);

  if (online && queuedCount === 0) return null;

  const handleManualSync = async () => {
    if (syncing || !online) return;
    setSyncing(true);
    try {
      await flushOfflineQueue();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div
      className="connection-notice"
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        flexWrap: 'wrap',
        zIndex: 99990,
      }}
    >
      <span>
        {!online
          ? `Offline mode${queuedCount > 0 ? ` · ${queuedCount} update${queuedCount > 1 ? 's' : ''} queued` : ' · Field updates will queue safely.'}`
          : `${syncing ? 'Syncing' : 'Pending'} ${queuedCount} offline update${queuedCount > 1 ? 's' : ''}...`}
      </span>
      {online && queuedCount > 0 && (
        <button
          type="button"
          onClick={handleManualSync}
          disabled={syncing}
          style={{
            border: '1px solid rgba(255,255,255,0.4)',
            background: 'rgba(255,255,255,0.16)',
            color: '#fff',
            borderRadius: '6px',
            padding: '2px 8px',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: syncing ? 'not-allowed' : 'pointer',
          }}
        >
          {syncing ? 'Syncing...' : 'Sync now'}
        </button>
      )}
    </div>
  );
}
