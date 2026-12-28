import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { FaWhatsapp, FaPaperPlane, FaSync, FaRobot } from 'react-icons/fa';
import { FiSearch, FiExternalLink, FiCheck, FiMessageSquare, FiX } from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import './WhatsAppInbox.css';

const QUICK_REPLIES = [
  'Namaste! Main aapki inquiry ke regarding connect kar raha hoon. Kya abhi 2 minute baat kar sakte hain?',
  'Maine aapka Quotation share kar diya hai, kripya review karke batayein.',
  'Dhanyavaad! Aapka callback schedule ho gaya hai, hamare advisor aapko time par call karenge.',
];

const WhatsAppInbox = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialPhone = searchParams.get('phone') || '';

  const [threads, setThreads] = useState([]);
  const [quickLeads, setQuickLeads] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [search, setSearch] = useState('');
  const [activePhone, setActivePhone] = useState(initialPhone);
  const [activeContactName, setActiveContactName] = useState('');
  const [activeLead, setActiveLead] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  const [showSimModal, setShowSimModal] = useState(false);
  const [simForm, setSimForm] = useState({ phone: '', contactName: '', message: 'Haanji, mujhe pricing & demo details chahiye thi.' });
  const [simulating, setSimulating] = useState(false);
  const [notice, setNotice] = useState('');

  const messagesEndRef = useRef(null);

  const fetchThreads = useCallback(async () => {
    try {
      const res = await growthService.getWhatsAppThreads(search ? { search } : {});
      if (res.data?.success) {
        const list = res.data.data || [];
        setThreads(list);
        setTotalUnread(res.data.totalUnread || 0);
        setQuickLeads(res.data.quickLeads || []);
        if (!activePhone && list.length > 0) {
          setActivePhone(list[0].phoneDigits);
          setActiveContactName(list[0].contactName);
        }
      }
    } catch (err) {
      console.error('Error loading WhatsApp threads:', err);
    }
  }, [search, activePhone]);

  const fetchMessages = useCallback(async (phone) => {
    if (!phone) return;
    try {
      const res = await growthService.getWhatsAppThreadMessages(phone);
      if (res.data?.success) {
        setMessages(res.data.data || []);
        setActiveLead(res.data.lead || null);
      }
    } catch (err) {
      console.error('Error loading thread messages:', err);
    }
  }, []);

  useEffect(() => {
    fetchThreads();
  }, [fetchThreads]);

  useEffect(() => {
    if (!activePhone) return;
    fetchMessages(activePhone);
    const timer = setInterval(() => {
      fetchMessages(activePhone);
      fetchThreads();
    }, 15000);
    return () => clearInterval(timer);
  }, [activePhone, fetchMessages, fetchThreads]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const selectThread = (phoneDigits, name = '') => {
    setActivePhone(phoneDigits);
    setActiveContactName(name);
    setSearchParams({ phone: phoneDigits });
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!activePhone || !replyText.trim()) return;
    try {
      setSending(true);
      const res = await growthService.sendWhatsAppReply({
        phone: activePhone,
        message: replyText.trim(),
        leadId: activeLead?._id || null,
        contactName: activeContactName,
      });
      if (res.data?.success) {
        setReplyText('');
        await Promise.all([fetchMessages(activePhone), fetchThreads()]);
      }
    } catch (err) {
      setNotice(err.response?.data?.message || 'Failed to send WhatsApp reply.');
    } finally {
      setSending(false);
    }
  };

  const handleSimulateReply = async (e) => {
    e.preventDefault();
    const targetPhone = simForm.phone || activePhone;
    if (!targetPhone) {
      alert('Enter or select a phone number first.');
      return;
    }
    try {
      setSimulating(true);
      const res = await growthService.simulateWhatsAppReply({
        phone: targetPhone,
        contactName: simForm.contactName || activeContactName,
        message: simForm.message,
      });
      if (res.data?.success) {
        setShowSimModal(false);
        setNotice(res.data.message);
        setTimeout(() => setNotice(''), 5000);
        const cleanDigits = targetPhone.replace(/\D/g, '').slice(-10);
        selectThread(cleanDigits, simForm.contactName || activeContactName);
        await Promise.all([fetchMessages(cleanDigits), fetchThreads()]);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Simulation failed');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="wa-inbox-page">
      <div className="wa-inbox-header">
        <div>
          <h1>
            <FaWhatsapp color="#16a34a" /> Two-Way WhatsApp Live Inbox
            {totalUnread > 0 && (
              <span className="wa-unread-pill">{totalUnread} Unread</span>
            )}
          </h1>
          <p>Chat two-way with clients directly inside CRM — every inbound & outbound message auto-syncs to the Lead Remark Trail.</p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setSimForm((f) => ({ ...f, phone: activePhone ? `+91${activePhone}` : f.phone }));
              setShowSimModal(true);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <FaRobot /> Simulate Client Reply
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              fetchThreads();
              if (activePhone) fetchMessages(activePhone);
            }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <FaSync /> Refresh
          </button>
          <Link to="/marketing/whatsapp" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
            Broadcast Campaigns
          </Link>
        </div>
      </div>

      {notice && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: '10px',
            background: '#dcfce7',
            color: '#166534',
            marginBottom: '12px',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      <div className="wa-inbox-shell">
        <div className="wa-threads-pane">
          <div className="wa-threads-search">
            <FiSearch color="#64748b" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search lead name or number..."
            />
          </div>

          <div className="wa-threads-list">
            {threads.length === 0 ? (
              <div style={{ padding: '18px', fontSize: '13px', color: '#64748b' }}>
                No WhatsApp threads yet. Pick any CRM Lead below or click <strong>Simulate Client Reply</strong>!
              </div>
            ) : (
              threads.map((t) => {
                const initials = (t.contactName || 'WA').slice(0, 2).toUpperCase();
                return (
                  <button
                    type="button"
                    key={t.phoneDigits}
                    className={`wa-thread-item ${activePhone === t.phoneDigits ? 'active' : ''}`}
                    onClick={() => selectThread(t.phoneDigits, t.contactName)}
                  >
                    <div className="wa-avatar">{initials}</div>
                    <div className="wa-thread-meta">
                      <div className="wa-thread-top">
                        <span className="wa-thread-name">{t.contactName}</span>
                        <span className="wa-thread-time">
                          {new Date(t.lastMessageAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <span className="wa-thread-preview">
                          {t.lastDirection === 'outbound' ? 'You: ' : ''}{t.lastMessage}
                        </span>
                        {t.unreadCount > 0 && <span className="wa-unread-pill">{t.unreadCount}</span>}
                      </div>
                    </div>
                  </button>
                );
              })
            )}

            {quickLeads.length > 0 && (
              <div style={{ borderTop: '1px solid #e2e8f0', padding: '10px 14px', background: '#f1f5f9' }}>
                <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', marginBottom: '8px' }}>
                  Quick Chat with Recent Leads
                </div>
                {quickLeads.slice(0, 6).map((ql) => {
                  const digits10 = String(ql.phone || '').replace(/\D/g, '').slice(-10);
                  if (!digits10) return null;
                  return (
                    <button
                      type="button"
                      key={ql._id}
                      onClick={() => selectThread(digits10, ql.name)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        border: 'none',
                        background: '#ffffff',
                        borderRadius: '8px',
                        padding: '7px 10px',
                        marginBottom: '6px',
                        cursor: 'pointer',
                        fontSize: '12.5px',
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <strong>{ql.name}</strong>
                      <span style={{ color: '#64748b' }}>{ql.phone}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="wa-chat-pane">
          {!activePhone ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b', flexDirection: 'column', gap: '8px', padding: '32px' }}>
              <FiMessageSquare size={36} />
              <div style={{ fontSize: '15px', fontWeight: 600 }}>Select a conversation or Lead to start chatting</div>
            </div>
          ) : (
            <>
              <div className="wa-chat-head">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '15px', color: '#0f172a' }}>
                    {activeLead?.name || activeContactName || `+91${activePhone}`}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    +91 {activePhone}
                    {activeLead?.company ? ` • ${activeLead.company}` : ''}
                    {activeLead?.status ? ` • Status: ${activeLead.status}` : ''}
                  </div>
                </div>
                {activeLead?._id && (
                  <Link
                    to={`/sales/leads/${activeLead._id}`}
                    className="btn btn-sm btn-secondary"
                    style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    Open Lead Profile <FiExternalLink size={12} />
                  </Link>
                )}
              </div>

              <div className="wa-chat-messages">
                {messages.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '24px', color: '#64748b', fontSize: '13px' }}>
                    No messages in this thread yet. Send your first WhatsApp greeting below!
                  </div>
                ) : (
                  messages.map((m) => (
                    <div key={m._id} className={`wa-msg-bubble ${m.direction}`}>
                      <div>{m.body}</div>
                      <div className="wa-msg-footer">
                        <span>
                          {new Date(m.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                        {m.direction === 'outbound' && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#059669' }}>
                            <FiCheck size={11} /> {m.status}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="wa-quick-chips">
                {QUICK_REPLIES.map((q, idx) => (
                  <button
                    type="button"
                    key={idx}
                    className="wa-chip-btn"
                    onClick={() => setReplyText(q)}
                  >
                    + Quick Reply {idx + 1}
                  </button>
                ))}
              </div>

              <form className="wa-compose-bar" onSubmit={handleSendReply}>
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type your WhatsApp reply (auto-logged in Lead Remark Trail)..."
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={sending || !replyText.trim()}
                  style={{ background: '#16a34a', border: 'none', borderRadius: '999px', padding: '10px 18px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <FaPaperPlane size={13} /> {sending ? 'Sending...' : 'Send'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>

      {showSimModal && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99995,
            padding: '16px',
          }}
          onClick={() => setShowSimModal(false)}
        >
          <div
            style={{
              background: 'var(--surface, #ffffff)',
              color: 'var(--text-primary, #0f172a)',
              border: '1px solid var(--border, #e2e8f0)',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '460px',
              padding: '20px 24px',
              boxShadow: '0 24px 64px rgba(15, 23, 42, 0.3)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '16px', color: 'var(--text-primary, #0f172a)' }}>Simulate Inbound WhatsApp Reply</h3>
              <button type="button" onClick={() => setShowSimModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary, #64748b)' }}>
                <FiX />
              </button>
            </div>
            <form onSubmit={handleSimulateReply} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary, #475569)' }}>Client Phone Number *</label>
                <input
                  type="text"
                  required
                  value={simForm.phone}
                  onChange={(e) => setSimForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="+91 9876543210"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border, #cbd5e1)', background: 'var(--bg-input, var(--surface, #fff))', color: 'var(--text-primary, #0f172a)', marginTop: '4px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary, #475569)' }}>Client Name (Optional)</label>
                <input
                  type="text"
                  value={simForm.contactName}
                  onChange={(e) => setSimForm((f) => ({ ...f, contactName: e.target.value }))}
                  placeholder="Matches CRM Lead automatically by phone"
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border, #cbd5e1)', background: 'var(--bg-input, var(--surface, #fff))', color: 'var(--text-primary, #0f172a)', marginTop: '4px' }}
                />
              </div>
              <div>
                <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary, #475569)' }}>Incoming Client Message *</label>
                <textarea
                  rows={3}
                  required
                  value={simForm.message}
                  onChange={(e) => setSimForm((f) => ({ ...f, message: e.target.value }))}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border, #cbd5e1)', background: 'var(--bg-input, var(--surface, #fff))', color: 'var(--text-primary, #0f172a)', marginTop: '4px', fontFamily: 'inherit' }}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={simulating} style={{ background: '#16a34a', border: 'none' }}>
                {simulating ? 'Simulating...' : 'Deliver Simulated Reply'}
              </button>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default WhatsAppInbox;
