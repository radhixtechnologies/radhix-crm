import { useCallback, useEffect, useState } from 'react';
import { FiCpu, FiCopy, FiMessageSquare, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function CallSummaryHub() {
  const [transcript, setTranscript] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [replies, setReplies] = useState([]);
  const [form, setForm] = useState({ title: '', shortcut: '', channel: 'all', body: '' });

  const loadReplies = useCallback(async () => {
    try {
      const res = await api.get('/inbox-tools/canned-replies');
      setReplies(res.data?.data || []);
    } catch {
      // ignore initial auth edge
    }
  }, []);

  useEffect(() => {
    loadReplies();
  }, [loadReplies]);

  const handleSummarize = async (e) => {
    e.preventDefault();
    if (transcript.trim().length < 10) {
      toast.error('Paste at least 10 characters of call notes or transcript.');
      return;
    }
    setAnalyzing(true);
    try {
      const res = await api.post('/inbox-tools/summarize-call', { transcript });
      setAnalysis(res.data?.data || null);
      toast.success('Call summary generated!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to analyze transcript.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAddReply = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/inbox-tools/canned-replies', form);
      toast.success(res.data?.message || 'Quick reply saved!');
      setForm({ title: '', shortcut: '', channel: 'all', body: '' });
      loadReplies();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save quick reply.');
    }
  };

  const copyText = (text) => {
    navigator.clipboard?.writeText(text).then(() => toast.success('Copied to clipboard!'), () => toast.info(text));
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiCpu /> Call Summary AI &amp; Quick Replies</h1>
          <p className="pro-hero-sub">Turn Hinglish/English call notes into sentiment, action items &amp; follow-up dates + manage team canned replies.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={loadReplies}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-grid-2">
        <div className="pro-card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Voice / Call Transcript Summarizer</h2>
          <form onSubmit={handleSummarize} style={{ display: 'grid', gap: 10 }}>
            <textarea
              className="pro-textarea"
              rows={6}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste call notes or transcript (e.g. 'Client interested hai, budget Rs 75,000, kal demo schedule karna hai aur WhatsApp par quotation bhejna hai.')"
            />
            <button type="submit" className="pro-btn pro-btn-primary" disabled={analyzing}>
              <FiCpu /> {analyzing ? 'Analyzing...' : 'Generate CRM Summary'}
            </button>
          </form>
          {analysis && (
            <div style={{ padding: 14, borderRadius: 12, background: 'rgba(79,70,229,0.06)', border: '1px solid rgba(79,70,229,0.22)', display: 'grid', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className={`pro-badge ${analysis.sentiment === 'positive' ? 'green' : analysis.sentiment === 'negative' ? 'red' : 'amber'}`}>Sentiment: {analysis.sentiment}</span>
                <span className="pro-badge indigo">Next Follow-Up: {formatDate(analysis.suggestedFollowUpDate)}</span>
                {analysis.detectedBudget && <span className="pro-badge sky">Budget: ₹{analysis.detectedBudget}</span>}
              </div>
              <div style={{ fontSize: 13.5 }}><strong>Summary:</strong> {analysis.summary}</div>
              <div>
                <strong style={{ fontSize: 13 }}>Recommended Action Items:</strong>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13 }}>
                  {(analysis.actionItems || []).map((item, idx) => <li key={idx}>{item}</li>)}
                </ul>
              </div>
              <div style={{ fontSize: 11.5, opacity: 0.72 }}>
                Mode: {analysis.engine === 'local-rules' ? 'Built-in instant parser (upgrades automatically when OPENAI_API_KEY / Whisper key is added)' : 'AI Hybrid Ready'}
              </div>
            </div>
          )}
        </div>

        <div className="pro-card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}><FiMessageSquare /> Shared Inbox Canned Replies</h2>
          <form onSubmit={handleAddReply} style={{ display: 'grid', gap: 8 }}>
            <div className="pro-form-grid">
              <input className="pro-input" required placeholder="Title (e.g. Pricing Intro)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <input className="pro-input" placeholder="Shortcut (/price)" value={form.shortcut} onChange={(e) => setForm({ ...form, shortcut: e.target.value })} />
              <select className="pro-select" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                <option value="all">All Channels</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
                <option value="ticket">Tickets</option>
              </select>
            </div>
            <textarea className="pro-textarea" rows={2} required placeholder="Reply message body *" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary"><FiPlus /> Save Quick Reply</button>
          </form>

          {replies.length === 0 ? (
            <div className="pro-empty">No saved replies yet.</div>
          ) : (
            <div style={{ display: 'grid', gap: 8, maxHeight: 340, overflowY: 'auto' }}>
              {replies.map((r) => (
                <div key={r._id} className="pro-kpi" style={{ display: 'grid', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{r.title} {r.shortcut && <code style={{ fontSize: 11 }}>{r.shortcut}</code>}</strong>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <span className="pro-badge slate">{r.channel}</span>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => copyText(r.body)}><FiCopy /></button>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete "${r.title}"?`)) return; try { await api.delete(`/inbox-tools/canned-replies/${r._id}`); toast.success(`Deleted "${r.title}"`); loadReplies(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, opacity: 0.85 }}>{r.body}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
