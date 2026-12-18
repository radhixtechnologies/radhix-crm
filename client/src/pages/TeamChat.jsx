import { useState, useRef, useEffect } from 'react';
import { FiSend, FiMessageCircle } from 'react-icons/fi';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function TeamChat() {
  const { user } = useAuth();
  const userId = user._id || user.id;
  const companyId = user.company?._id || user.company?.id || user.company;
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sync, setSync] = useState('');
  const list = useRef(null);
  const nonce = useRef(null);
  const pinned = useRef(true);
  const version = useRef(0);

  useEffect(() => {
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending || !active || document.hidden) return;
      pending = true;
      const id = version.current;
      try {
        const { data } = await api.get('/team-chat');
        if (active && id === version.current) {
          setRows(data.data);
          const latest = data.data.findLast(row => row.author !== userId);
          try { localStorage.setItem('chat:last:' + companyId + ':' + userId, latest?._id || 'empty'); }
          catch { /* Storage is optional. */ }
          setSync('');
        }
      } catch (err) {
        if (active) {
          if ([401,403].includes(err.response?.status)) setRows(null);
          setSync(err.response?.data?.message || 'Connection interrupted. Retrying...');
        }
      } finally { pending = false; }
    }
    refresh();
    const timer = setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [userId, companyId]);

  useEffect(() => {
    if (pinned.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [rows]);

  async function send(event) {
    event.preventDefault();
    if (busy || !draft.trim()) return;
    setBusy(true);
    setError('');
    try {
      nonce.current ||= Array.from(crypto.getRandomValues(new Uint8Array(18)), n => n.toString(16).padStart(2, '0')).join('');
      const { data } = await api.post('/team-chat', { text: draft, nonce: nonce.current });
      version.current++;
      pinned.current = true;
      setRows(old => [...(old || []).filter(row => row._id !== data.data._id), data.data].slice(-100));
      nonce.current = null;
      setDraft('');
    } catch {
      setError('Delivery unconfirmed. Retry with the same text to avoid a duplicate.');
    } finally { setBusy(false); }
  }

  return <main className="team-room">
    <h1 className="page-title"><FiMessageCircle /> Team chat</h1>
    <small>Visible to your company. Showing the latest 100 messages.</small>
    {sync && <p role="status">{sync}</p>}
    <div role="log" aria-label="Company messages" ref={list} onScroll={event => {
      const box = event.currentTarget;
      pinned.current = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    }}>
      {!rows && !sync && <p>Loading conversation...</p>}
      {rows?.length === 0 && <p>No messages yet.</p>}
      {rows?.map(row => <article key={row._id} data-own={row.author === (user._id || user.id)}>
        <strong>{row.name}</strong> <time>{new Date(row.createdAt).toLocaleString()}</time>
        <p>{row.text}</p>
      </article>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <form onSubmit={send}>
      <textarea aria-label="Team message" placeholder="Write to your company..." maxLength={2000} rows={2}
        disabled={busy || !rows} value={draft} onChange={event => { nonce.current = null; setDraft(event.target.value); }} />
      <button className="btn btn-primary" disabled={busy || !rows || !draft.trim()}><FiSend /> {busy ? 'Sending...' : 'Send'}</button>
    </form>
  </main>;
}
