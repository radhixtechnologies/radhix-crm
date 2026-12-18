import { pendingCount, syncReads, watchReads } from '../../services/readSync';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router-dom';
import { stages, useStages } from '../../services/stageSync';

export default function StageSync() {
  const reads = useSyncExternalStore(watchReads, pendingCount);
  const { rows, busy } = useStages();
  const [error, setError] = useState('');
  function run() {
    setError('');
    syncReads();
    stages.sync(true).catch(() => setError('Sync paused. Check browser storage and refresh.'));
  }
  useEffect(() => {
    stages.init();
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, []);
  if (!rows.length && !reads) return null;
  return <aside className="stage-sync">
    {reads > 0 && <div role="status">{reads} notification updates pending in this tab. <button className="btn btn-outline" onClick={syncReads}>Retry sync</button></div>}
    {rows.length > 0 && <details>
      <summary aria-live="polite">{busy ? 'Syncing' : rows.some(row => row.issue) ? 'Review changes' : 'Waiting for connection'} &middot; {rows.length} lead changes</summary>
      <p>Keep this tab open and stay signed in. Pending changes sync when you reconnect.</p>
      {rows.map(row => <div key={row.id}>
        <Link to={'/sales/leads/' + row.id}>Lead &hellip;{row.id.slice(-6)}</Link>
        <span>{row.from} &rarr; {row.to}</span>
        {row.issue === 'conflict' && <strong>Record changed. Review the latest stage.</strong>}
        {row.issue === 'blocked' && <strong>Record unavailable or access denied.</strong>}
        {row.issue === 'retry' && <strong>Delivery unconfirmed. Retry when connected.</strong>}
        <button className="btn btn-outline" disabled={busy} onClick={() => stages.discard(row.id)}>Discard</button>
      </div>)}
      <button className="btn btn-primary" disabled={busy} onClick={run}>Retry sync</button>
      {error && <p role="alert">{error}</p>}
    </details>}
  </aside>;
}