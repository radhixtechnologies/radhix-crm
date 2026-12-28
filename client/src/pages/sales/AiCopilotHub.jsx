import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  FiCpu,
  FiZap,
  FiMessageSquare,
  FiEdit3,
  FiSend,
  FiCopy,
  FiArrowRight,
  FiThermometer,
  FiAlertTriangle,
} from 'react-icons/fi';
import DealRiskAlertsPanel from './DealRiskAlertsPanel';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const QUICK_PROMPTS = [
  'Is mahine kitna revenue collect hua?',
  'Kitne overdue invoices baki hain?',
  'Best lead source kaunsa hai?',
  'Aaj kitne follow-ups aur visits hain?',
  'Hot leads aur deals summary do',
];

export default function AiCopilotHub() {
  const [tab, setTab] = useState('scores');
  const [tier, setTier] = useState('');
  const [leads, setLeads] = useState([]);
  const [summary, setSummary] = useState({ total: 0, hot: 0, warm: 0, cold: 0, avgScore: 0 });
  const [loading, setLoading] = useState(true);

  const [question, setQuestion] = useState('');
  const [chatLog, setChatLog] = useState([
    {
      role: 'bot',
      text: 'Namaste! Apne live CRM data se kuch bhi poochho (English ya Hinglish me) — revenue, overdue invoices, hot leads, best source, follow-ups.',
    },
  ]);
  const [asking, setAsking] = useState(false);

  const [draftForm, setDraftForm] = useState({
    purpose: 'follow_up',
    language: 'hinglish',
    leadName: 'Rajesh Sharma',
    product: 'CRM Automation Plan',
    amount: '45000',
  });
  const [draftOutput, setDraftOutput] = useState('');

  const loadScores = useCallback(async () => {
    setLoading(true);
    try {
      const res = await proSuiteService.getLeadScores(tier);
      setLeads(res.data?.leads || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to compute lead scores');
    } finally {
      setLoading(false);
    }
  }, [tier]);

  useEffect(() => {
    loadScores();
  }, [loadScores]);

  const handleAsk = async (preset) => {
    const q = (preset || question).trim();
    if (!q) return;
    setChatLog((prev) => [...prev, { role: 'user', text: q }]);
    setQuestion('');
    setAsking(true);
    try {
      const res = await proSuiteService.askCopilot(q);
      setChatLog((prev) => [
        ...prev,
        {
          role: 'bot',
          text: res.data?.answer || 'No answer available.',
          cards: res.data?.cards || [],
          link: res.data?.link || null,
        },
      ]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Copilot error');
    } finally {
      setAsking(false);
    }
  };

  const handleGenerateDraft = async (e) => {
    e.preventDefault();
    try {
      const res = await proSuiteService.generateDraft(draftForm);
      setDraftOutput(res.data?.draft || '');
    } catch {
      toast.error('Could not generate draft');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiCpu style={{ color: '#7c3aed' }} /> AI Lead Scoring &amp; Business Copilot</h1>
          <p className="pro-hero-sub">Live Hot/Warm/Cold scoring, natural-language Hinglish/English CRM answers &amp; smart message writer.</p>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiThermometer style={{ color: '#dc2626' }} /> Hot Leads (70+)</div>
          <div className="pro-kpi-val" style={{ color: '#dc2626' }}>{summary.hot}</div>
          <div className="pro-kpi-sub">Call immediately</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiZap style={{ color: '#d97706' }} /> Warm Leads (40–69)</div>
          <div className="pro-kpi-val" style={{ color: '#d97706' }}>{summary.warm}</div>
          <div className="pro-kpi-sub">Ready for nurturing</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiCpu /> Cold Leads (&lt;40)</div>
          <div className="pro-kpi-val">{summary.cold}</div>
          <div className="pro-kpi-sub">Re-engage via drip</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Avg Lead Quality</div>
          <div className="pro-kpi-val" style={{ color: '#4f46e5' }}>{summary.avgScore}/100</div>
          <div className="pro-kpi-sub">Across {summary.total} active leads</div>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'scores' ? 'active' : ''}`} onClick={() => setTab('scores')}>
          <FiZap /> Live Lead Scores
        </button>
        <button type="button" className={`pro-tab ${tab === 'ask' ? 'active' : ''}`} onClick={() => setTab('ask')}>
          <FiMessageSquare /> Ask Business Copilot
        </button>
        <button type="button" className={`pro-tab ${tab === 'draft' ? 'active' : ''}`} onClick={() => setTab('draft')}>
          <FiEdit3 /> Smart Draft Writer
        </button>
        <button type="button" className={`pro-tab ${tab === 'risk' ? 'active' : ''}`} onClick={() => setTab('risk')}>
          <FiAlertTriangle /> Risk &amp; Churn Alerts
        </button>
      </div>

      {tab === 'scores' && (
        <div className="pro-card">
          <div className="pro-actions" style={{ marginBottom: 14 }}>
            {['', 'hot', 'warm', 'cold'].map((t) => (
              <button
                key={t || 'all'}
                type="button"
                className={`pro-btn pro-btn-sm ${tier === t ? 'pro-btn-primary' : 'pro-btn-ghost'}`}
                onClick={() => setTier(t)}
              >
                {t ? t.toUpperCase() : 'ALL'}
              </button>
            ))}
          </div>
          {loading ? (
            <div className="pro-empty">Scoring leads from live signals...</div>
          ) : leads.length === 0 ? (
            <div className="pro-empty">No active leads match this tier.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Score</th>
                    <th>Lead</th>
                    <th>Source / Stage</th>
                    <th>Why This Score</th>
                    <th>Recommended Next Action</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((l) => (
                    <tr key={l._id}>
                      <td>
                        <span className={`pro-badge ${l.tier === 'hot' ? 'red' : l.tier === 'warm' ? 'amber' : 'slate'}`}>
                          {l.score} · {l.tier.toUpperCase()}
                        </span>
                      </td>
                      <td>
                        <strong>{l.name}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{l.phone || l.email}</div>
                      </td>
                      <td>
                        {l.source}
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{l.status}</div>
                      </td>
                      <td style={{ fontSize: 12, color: '#475569' }}>{l.reasons.join(' · ') || 'Standard baseline'}</td>
                      <td style={{ fontSize: 12, fontWeight: 600 }}>{l.nextAction}</td>
                      <td>
                        <Link to={`/sales/leads/${l._id}`} className="pro-btn pro-btn-ghost pro-btn-sm">
                          Open <FiArrowRight />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'ask' && (
        <div className="pro-card">
          <div className="pro-actions" style={{ marginBottom: 14 }}>
            {QUICK_PROMPTS.map((p) => (
              <button key={p} type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => handleAsk(p)}>
                {p}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 240, maxHeight: 420, overflowY: 'auto', padding: '4px 0 14px' }}>
            {chatLog.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: '82%',
                  background: m.role === 'user' ? '#4f46e5' : '#f1f5f9',
                  color: m.role === 'user' ? '#fff' : '#0f172a',
                  padding: '11px 14px',
                  borderRadius: 14,
                  fontSize: 13.5,
                }}
              >
                <div>{m.text}</div>
                {m.cards?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
                    {m.cards.map((c, idx) => (
                      <div key={idx} style={{ background: '#fff', color: '#0f172a', padding: '8px 12px', borderRadius: 10, border: '1px solid #e2e8f0' }}>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{c.label}</div>
                        <div style={{ fontWeight: 800, fontSize: 15 }}>{c.value}</div>
                      </div>
                    ))}
                  </div>
                )}
                {m.link && (
                  <Link to={m.link.url} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 8, fontSize: 12, fontWeight: 700, color: '#4f46e5' }}>
                    {m.link.label} <FiArrowRight />
                  </Link>
                )}
              </div>
            ))}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); handleAsk(); }} style={{ display: 'flex', gap: 10 }}>
            <input
              className="pro-input"
              placeholder="Ask in Hinglish or English... e.g. Is mahine revenue kitna hua?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit" className="pro-btn pro-btn-primary" disabled={asking}>
              <FiSend /> {asking ? 'Thinking...' : 'Ask'}
            </button>
          </form>
        </div>
      )}

      {tab === 'draft' && (
        <div className="pro-grid-2">
          <div className="pro-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Generate Message Draft</h3>
            <form onSubmit={handleGenerateDraft} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Template Purpose</label>
                  <select className="pro-select" value={draftForm.purpose} onChange={(e) => setDraftForm((p) => ({ ...p, purpose: e.target.value }))}>
                    <option value="follow_up">Proposal Follow-up</option>
                    <option value="whatsapp_intro">WhatsApp Intro</option>
                    <option value="quotation_cover">Quotation Cover Note</option>
                    <option value="payment_reminder">Payment Reminder</option>
                    <option value="cold_pitch">Cold Outreach Pitch</option>
                  </select>
                </div>
                <div className="pro-field">
                  <label>Language</label>
                  <select className="pro-select" value={draftForm.language} onChange={(e) => setDraftForm((p) => ({ ...p, language: e.target.value }))}>
                    <option value="hinglish">Hinglish (Friendly India)</option>
                    <option value="english">Professional English</option>
                  </select>
                </div>
              </div>
              <div className="pro-field">
                <label>Lead / Client Name</label>
                <input className="pro-input" value={draftForm.leadName} onChange={(e) => setDraftForm((p) => ({ ...p, leadName: e.target.value }))} />
              </div>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Product / Service</label>
                  <input className="pro-input" value={draftForm.product} onChange={(e) => setDraftForm((p) => ({ ...p, product: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Amount (₹ optional)</label>
                  <input type="number" className="pro-input" value={draftForm.amount} onChange={(e) => setDraftForm((p) => ({ ...p, amount: e.target.value }))} />
                </div>
              </div>
              <button type="submit" className="pro-btn pro-btn-primary">
                <FiZap /> Generate Draft
              </button>
            </form>
          </div>
          <div className="pro-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Ready-to-Send Draft</h3>
              {draftOutput && (
                <button
                  type="button"
                  className="pro-btn pro-btn-emerald pro-btn-sm"
                  onClick={() => {
                    navigator.clipboard.writeText(draftOutput);
                    toast.success('Draft copied!');
                  }}
                >
                  <FiCopy /> Copy
                </button>
              )}
            </div>
            <textarea
              className="pro-textarea"
              rows={10}
              value={draftOutput}
              onChange={(e) => setDraftOutput(e.target.value)}
              placeholder="Click Generate Draft to create a polished WhatsApp/Email message..."
            />
          </div>
        </div>
      )}

      {tab === 'risk' && <DealRiskAlertsPanel />}
    </div>
  );
}
