export const storageKey = 'crm:pending-stages:v1';
const stages = ['new', 'contacted', 'qualified', 'converted', 'lost'];
const validId = value => typeof value === 'string' && /^[a-f0-9]{24}$/i.test(value);
const valid = row => row && validId(row.id) && stages.includes(row.from) && stages.includes(row.to)
  && row.from !== row.to && typeof row.version === 'string' && Number.isFinite(Date.parse(row.version));

export function createQueue({ storage, session, send, online, changed }) {
  let rows = [];
  let busy = false;
  let listeners = new Set();
  let snapshot = { rows, busy };
  let owner;
  function notify() {
    snapshot = { rows, busy };
    listeners.forEach(listener => listener());
  }
  function commit(next) {
    if (session() !== owner) throw new Error('Sign-in changed. Reload before editing.');
    if (next.length) storage.setItem(storageKey, JSON.stringify({ owner, rows: next }));
    else storage.removeItem(storageKey);
    rows = next;
    notify();
  }
  function init() {
    if (busy) return;
    owner = session();
    rows = [];
    try {
      const saved = JSON.parse(storage.getItem(storageKey));
      if (validId(owner) && saved?.owner === owner && Array.isArray(saved.rows)) {
        rows = saved.rows.filter(valid).slice(0,100);
      } else storage.removeItem(storageKey);
    } catch { /* No durable storage, online changes still work. */ }
    notify();
  }
  function enqueue(lead, to) {
    const row = { id: lead._id, from: lead.status, to, version: lead.updatedAt };
    if (!valid(row) || !validId(owner)) throw new Error('Offline changes need a recent record and active session.');
    if (busy || rows.some(r => r.id === row.id)) throw new Error('This change is already waiting to sync.');
    if (rows.length >= 100) throw new Error('Sync the current changes before adding more.');
    commit([...rows, row]);
  }
  async function sync(retry = false) {
    if (busy || !online() || !owner || !rows.length) return;
    busy = true;
    notify();
    let refresh = false;
    try {
      for (const row of [...rows]) {
        if (!online() || session() !== owner) break;
        if (row.issue && !(retry && row.issue === 'retry')) continue;
        try {
          await send(row, owner);
        } catch (error) {
          if (session() !== owner) break;
          const code = error.response?.status;
          const issue = code === 409 ? 'conflict' : [400,401,403,404].includes(code) ? 'blocked' : 'retry';
          commit(rows.map(item => item === row ? { ...item, issue } : item));
          if (issue === 'retry' || code === 401) break;
          refresh = true;
          continue;
        }
        if (session() !== owner) break;
        commit(rows.filter(item => item !== row));
        refresh = true;
      }
    } finally {
      busy = false;
      if (session() !== owner) init();
      else notify();
      if (refresh) changed();
    }
  }
  return {
    init, enqueue, sync,
    discard(id) { if (!busy) commit(rows.filter(row => row.id !== id)); },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    snapshot: () => snapshot,
  };
}