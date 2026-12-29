import { useState } from 'react';
import { FiHelpCircle, FiX, FiSend } from 'react-icons/fi';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { launchService } from '../../services/launchService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const HIDDEN_HELP_PREFIXES = [
  '/login', '/signup', '/forgot-password', '/reset-password',
  '/pricing', '/book-demo', '/contact', '/privacy', '/terms',
  '/refund-policy', '/data-deletion', '/status', '/changelog',
  '/developers', '/portal', '/contract', '/quote', '/f/', '/forms', '/book', '/offer', '/freelancer',
];

export default function NeedHelpWidget() {
  const { isAuthenticated, roleSlug } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: 'bug', priority: 'medium', subject: '', description: '' });
  const [sending, setSending] = useState(false);

  const isHidden = !isAuthenticated || roleSlug === 'freelancer' || pathname === '/' || HIDDEN_HELP_PREFIXES.some((p) => pathname.startsWith(p));
  if (isHidden) return null;

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await launchService.submitSupportTicket({
        ...form,
        routeUrl: window.location.pathname,
        userAgent: navigator.userAgent,
      });
      toast.success(res.data?.message || 'Support request sent!');
      setForm({ category: 'bug', priority: 'medium', subject: '', description: '' });
      setOpen(false);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send request');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Need Help"
        className="rx-help-float-btn"
      >
        <FiHelpCircle color="#4f46e5" size={15} /> Help
      </button>
      <style>{`
        .rx-help-float-btn {
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 86;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 999px;
          border: 1px solid #cbd5e1;
          background: rgba(255,255,255,0.95);
          color: #334155;
          font-size: 12px;
          font-weight: 700;
          box-shadow: 0 8px 22px rgba(15,23,42,0.1);
          cursor: pointer;
          backdrop-filter: blur(8px);
          transition: transform 0.18s ease, box-shadow 0.18s ease;
        }
        .rx-help-float-btn:hover { transform: translateY(-2px); box-shadow: 0 12px 26px rgba(79,70,229,0.18); }
        [data-theme='dark'] .rx-help-float-btn, .dark .rx-help-float-btn {
          background: rgba(15,23,42,0.92); color: #e2e8f0; border-color: #334155;
        }
        @media (max-width: 768px) {
          .rx-help-float-btn { bottom: calc(80px + env(safe-area-inset-bottom, 0px)); right: 12px; padding: 6px 10px; font-size: 11px; }
        }
      `}</style>

      {open && (
        <div className="pro-modal-backdrop" onClick={() => setOpen(false)}>
          <div className="pro-modal" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Need Help or Report an Issue</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button>
            </div>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#64748b' }}>
              Check our quick guides in <Link to="/help" onClick={() => setOpen(false)} style={{ color: '#4f46e5', fontWeight: 700 }}>Help Center</Link> or submit a ticket below.
            </p>
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Type</label>
                  <select className="pro-select" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}>
                    <option value="bug">Bug Report</option>
                    <option value="feature">Feature Request</option>
                    <option value="billing">Billing / Plan</option>
                    <option value="general">Setup Question</option>
                  </select>
                </div>
                <div className="pro-field">
                  <label>Priority</label>
                  <select className="pro-select" value={form.priority} onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>
              </div>
              <div className="pro-field">
                <label>Subject *</label>
                <input className="pro-input" required placeholder="Short summary..." value={form.subject} onChange={(e) => setForm((p) => ({ ...p, subject: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Details *</label>
                <textarea className="pro-textarea" rows={4} required placeholder="What happened or what do you need?" value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary" disabled={sending}><FiSend /> {sending ? 'Sending...' : 'Submit Ticket'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
