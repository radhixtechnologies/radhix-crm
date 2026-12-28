import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  FiX,
  FiPhone,
  FiMail,
  FiExternalLink,
  FiCheckCircle,
  FiClock,
  FiMessageSquare,
  FiSend,
  FiArrowRight,
  FiUserCheck,
  FiBriefcase,
  FiCalendar,
} from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { formatCurrency, formatTime12h } from '../../utils/format';
import { toast } from '../../utils/toast';
import VoiceRemarkButton from './VoiceRemarkButton';
import './LeadFollowUpDrawer.css';

const OUTCOMES = [
  { id: 'connected', label: 'Call Connected', remarkType: 'call' },
  { id: 'no_answer', label: 'No Answer', remarkType: 'call' },
  { id: 'callback', label: 'Callback Asked', remarkType: 'call' },
  { id: 'whatsapp', label: 'WhatsApp Sent', remarkType: 'whatsapp' },
  { id: 'meeting', label: 'Meeting Done', remarkType: 'meeting' },
  { id: 'interested', label: 'Interested', remarkType: 'remark' },
  { id: 'not_interested', label: 'Not Interested', remarkType: 'remark' },
];

const STATUS_STYLE = {
  new: { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' },
  contacted: { bg: '#fffbeb', color: '#b45309', border: '#fde68a' },
  qualified: { bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' },
  converted: { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' },
  lost: { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' },
};

const getCleanPhone = (phone) => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length === 10 ? `91${digits}` : digits;
};

const LeadFollowUpDrawer = ({ isOpen, lead, onClose, onLeadUpdated, onConvertClick }) => {
  const navigate = useNavigate();
  const [detail, setDetail] = useState(null);
  const [followUps, setFollowUps] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completingId, setCompletingId] = useState('');
  const [error, setError] = useState('');

  const [outcome, setOutcome] = useState('connected');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState('');
  const [temperature, setTemperature] = useState('');
  const [nextFollowUpDate, setNextFollowUpDate] = useState('');
  const [nextFollowUpTime, setNextFollowUpTime] = useState('11:00');
  const [completePrevious, setCompletePrevious] = useState(true);

  const activeLead = detail && detail._id === lead?._id ? detail : lead;

  const loadDrawerData = useCallback(async (leadId) => {
    if (!leadId) return;
    setLoading(true);
    setError('');
    try {
      const [leadRes, fuRes] = await Promise.all([
        salesService.getLead(leadId),
        salesService.getFollowUps({ type: 'lead', relatedId: leadId, limit: 50 }),
      ]);
      const freshLead = leadRes?.data?.data;
      if (freshLead) {
        setDetail(freshLead);
        setStatus(freshLead.status || 'new');
        setTemperature(freshLead.leadTemperature || 'cold');
        // Keep Next Follow-up Date blank on open so logging a remark never silently overwrites an existing scheduled date
        setNextFollowUpDate('');
        setNextFollowUpTime(freshLead.followUpTime || '11:00');
      }
      const fuList = fuRes?.data?.data || [];
      setFollowUps(Array.isArray(fuList) ? fuList : []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load follow-up history.');
    } finally {
      setLoading(false);
    }
  }, []);

  const leadId = lead?._id;
  useEffect(() => {
    if (!isOpen || !leadId) return;
    setContent('');
    setOutcome('connected');
    setNextFollowUpDate('');
    loadDrawerData(leadId);
  }, [isOpen, leadId, loadDrawerData]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !lead) return null;

  const applyPreset = (days, time = '11:00') => {
    setNextFollowUpDate(dayjs().add(days, 'day').format('YYYY-MM-DD'));
    setNextFollowUpTime(time);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const pickedOutcome = OUTCOMES.find((o) => o.id === outcome);
    const trimmed = content.trim();
    if (!trimmed && !nextFollowUpDate) {
      setError('Please write a remark or select a next follow-up date.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const payload = {
        content: trimmed || `${pickedOutcome?.label || 'Follow-up'} — scheduled next follow-up`,
        remarkType: nextFollowUpDate ? (pickedOutcome?.remarkType === 'call' ? 'call' : 'followup') : (pickedOutcome?.remarkType || 'remark'),
        outcome,
        status: status || undefined,
        leadTemperature: temperature || undefined,
        nextFollowUpDate: nextFollowUpDate || null,
        nextFollowUpTime: nextFollowUpDate ? nextFollowUpTime || '11:00' : '',
        createFollowUpTask: Boolean(nextFollowUpDate),
        completePreviousPending: Boolean(nextFollowUpDate && completePrevious),
      };
      const res = await salesService.addLeadNote(activeLead._id, payload);
      const updated = res?.data?.data;
      if (updated) {
        setDetail(updated);
        onLeadUpdated?.(updated);
      }
      setContent('');
      toast.success(nextFollowUpDate ? 'Remark saved & follow-up scheduled!' : 'Remark saved to lead timeline.');
      await loadDrawerData(activeLead._id);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to save remark / follow-up.');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteFollowUp = async (fuId) => {
    setCompletingId(fuId);
    try {
      await salesService.updateFollowUp(fuId, { status: 'completed' });
      toast.success('Follow-up marked as completed.');
      await loadDrawerData(activeLead._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not complete follow-up.');
    } finally {
      setCompletingId('');
    }
  };

  const statusTone = STATUS_STYLE[activeLead.status] || { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  const waDigits = getCleanPhone(activeLead.phone);
  const ownerName = activeLead.assignedTo?.user?.name || activeLead.assignedTo?.employeeId || 'Unassigned';
  const clientId = activeLead.convertedToClient?._id || activeLead.convertedToClient;
  const dealId = activeLead.convertedToDeal?._id || activeLead.convertedToDeal;
  const isConverted = activeLead.status === 'converted' || Boolean(clientId || dealId);
  const todayStr = dayjs().format('YYYY-MM-DD');
  const tomorrowStr = dayjs().add(1, 'day').format('YYYY-MM-DD');
  const currentFuDateStr = activeLead.followUpDate ? dayjs(activeLead.followUpDate).format('YYYY-MM-DD') : '';
  const currentFuTimeNice = formatTime12h(activeLead.followUpTime);
  const currentFuSummary = !currentFuDateStr
    ? { label: 'Not scheduled yet', tone: '#64748b', bg: '#f1f5f9', border: '#cbd5e1' }
    : currentFuDateStr < todayStr
      ? { label: `Overdue: ${dayjs(activeLead.followUpDate).format('DD MMM YYYY')}${currentFuTimeNice ? ` at ${currentFuTimeNice}` : ''}`, tone: '#dc2626', bg: '#fef2f2', border: '#fecaca' }
      : currentFuDateStr === todayStr
        ? { label: `Today${currentFuTimeNice ? ` at ${currentFuTimeNice}` : ' (no time set)'}`, tone: '#b45309', bg: '#fffbeb', border: '#fde68a' }
        : currentFuDateStr === tomorrowStr
          ? { label: `Tomorrow (${dayjs(activeLead.followUpDate).format('DD MMM')})${currentFuTimeNice ? ` at ${currentFuTimeNice}` : ''}`, tone: '#047857', bg: '#ecfdf5', border: '#a7f3d0' }
          : { label: `${dayjs(activeLead.followUpDate).format('DD MMM YYYY')}${currentFuTimeNice ? ` at ${currentFuTimeNice}` : ''}`, tone: '#1d4ed8', bg: '#eff6ff', border: '#bfdbfe' };

  const notesList = Array.isArray(activeLead.notes) ? [...activeLead.notes].reverse() : [];
  const timelineItems = [
    ...followUps.map((fu) => ({
      kind: 'followup',
      id: `fu-${fu._id}`,
      rawId: fu._id,
      date: fu.scheduledDate || fu.createdAt,
      title: fu.title || 'Follow-up Task',
      content: fu.description || fu.notes || '',
      status: fu.status || 'pending',
      time: fu.scheduledTime || '',
      author: fu.assignedTo?.user?.name || '',
    })),
    ...notesList.map((n, idx) => ({
      kind: 'remark',
      id: `note-${n._id || idx}`,
      date: n.addedAt || n.createdAt,
      title: n.outcome ? `${n.remarkType || n.type || 'Remark'} • ${String(n.outcome).replace(/_/g, ' ')}` : (n.remarkType || n.type || 'Remark'),
      content: n.content || '',
      status: 'logged',
      nextDate: n.nextFollowUpDate || null,
      nextTime: n.nextFollowUpTime || '',
      author: n.addedBy?.name || n.addedByEmployeeName || n.addedByName || '',
    })),
  ].sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0));

  return (
    <div className="lfd-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Lead follow-up drawer">
      <aside className="lfd-panel" onClick={(e) => e.stopPropagation()}>
        <header className="lfd-header">
          <div className="lfd-header-top">
            <div className="lfd-title-wrap">
              <h2 className="lfd-name">{activeLead.name || 'Lead Details'}</h2>
              <p className="lfd-sub">
                <span>{activeLead.company || 'No company'}</span>
                <span>•</span>
                <span>Owner: {ownerName}</span>
              </p>
            </div>
            <button type="button" className="lfd-close" onClick={onClose} aria-label="Close drawer">
              <FiX size={18} />
            </button>
          </div>

          <div className="lfd-badges">
            <span
              className="lfd-badge"
              style={{ background: statusTone.bg, color: statusTone.color, borderColor: statusTone.border }}
            >
              {activeLead.status || 'new'}
            </span>
            {activeLead.leadTemperature && (
              <span className="lfd-badge" style={{ background: '#f8fafc', color: '#475569', borderColor: '#cbd5e1' }}>
                {activeLead.leadTemperature}
              </span>
            )}
            <span className="lfd-badge value">{formatCurrency(activeLead.value || 0, activeLead.currency || 'INR')}</span>
            {activeLead.source === 'meta' && (
              <span className="lfd-badge meta">
                Meta Ads
                {activeLead.metaAttribution?.campaignName || activeLead.metaAttribution?.adName
                  ? ` • ${activeLead.metaAttribution.adName || activeLead.metaAttribution.campaignName}`
                  : ''}
              </span>
            )}
          </div>

          <div className="lfd-quick-actions">
            {activeLead.phone && (
              <a className="lfd-qbtn" href={`tel:${activeLead.phone}`}>
                <FiPhone size={13} /> Call
              </a>
            )}
            {waDigits && (
              <a
                className="lfd-qbtn whatsapp"
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FiMessageSquare size={13} /> WhatsApp
              </a>
            )}
            {activeLead.email && (
              <a className="lfd-qbtn" href={`mailto:${activeLead.email}`}>
                <FiMail size={13} /> Email
              </a>
            )}
            <button
              type="button"
              className="lfd-qbtn"
              onClick={() => {
                onClose?.();
                navigate(`/sales/leads/${activeLead._id}`);
              }}
            >
              <FiExternalLink size={13} /> Full Details
            </button>
            {isConverted ? (
              <>
                {clientId && (
                  <button
                    type="button"
                    className="lfd-qbtn linked"
                    onClick={() => {
                      onClose?.();
                      navigate(`/sales/clients/${clientId}`);
                    }}
                  >
                    <FiUserCheck size={13} /> View Client
                  </button>
                )}
                {dealId && (
                  <button
                    type="button"
                    className="lfd-qbtn linked"
                    onClick={() => {
                      onClose?.();
                      navigate(`/sales/deals/${dealId}`);
                    }}
                  >
                    <FiBriefcase size={13} /> View Deal
                  </button>
                )}
              </>
            ) : (
              onConvertClick && (
                <button
                  type="button"
                  className="lfd-qbtn convert"
                  onClick={() => onConvertClick(activeLead)}
                >
                  <FiArrowRight size={13} /> Convert
                </button>
              )
            )}
          </div>
        </header>

        <div className="lfd-body">
          {/* Quick Remark + Follow-up Form */}
          <form className="lfd-card" onSubmit={handleSubmit}>
            <div className="lfd-card-title">
              <span>Add Remark &amp; Next Follow-up</span>
              <VoiceRemarkButton
                compact
                onParsed={(parsed) => {
                  setContent((prev) => (prev ? `${prev}\n${parsed.content}` : parsed.content));
                  if (parsed.outcome) setOutcome(parsed.outcome);
                  if (parsed.temperature) setTemperature(parsed.temperature);
                  if (parsed.nextFollowUpDate) setNextFollowUpDate(parsed.nextFollowUpDate);
                  if (parsed.nextFollowUpTime) setNextFollowUpTime(parsed.nextFollowUpTime);
                }}
              />
            </div>

            {error && <div className="lfd-error" style={{ marginBottom: 10 }}>{error}</div>}

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                padding: '8px 11px',
                borderRadius: 10,
                border: `1px solid ${currentFuSummary.border}`,
                background: currentFuSummary.bg,
                color: currentFuSummary.tone,
                fontSize: 12,
                fontWeight: 700,
                marginBottom: 12,
                flexWrap: 'wrap',
              }}
            >
              <span><FiCalendar size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />Current Scheduled Follow-up:</span>
              <span>{currentFuSummary.label}</span>
            </div>

            <div className="lfd-outcomes">
              {OUTCOMES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`lfd-outcome-chip ${outcome === item.id ? 'is-active' : ''}`}
                  onClick={() => setOutcome(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <textarea
              className="lfd-textarea"
              placeholder="Write what happened on the call / client requirement / remark..."
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />

            <div className="lfd-grid-2">
              <div className="lfd-field">
                <label htmlFor="lfd-status">Stage / Status</label>
                <select id="lfd-status" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="qualified">Qualified</option>
                  <option value="lost">Lost</option>
                  {activeLead.status === 'converted' && <option value="converted">Converted</option>}
                </select>
              </div>
              <div className="lfd-field">
                <label htmlFor="lfd-temp">Temperature</label>
                <select id="lfd-temp" value={temperature} onChange={(e) => setTemperature(e.target.value)}>
                  <option value="cold">Cold</option>
                  <option value="warm">Warm</option>
                  <option value="hot">Hot</option>
                  <option value="qualified">Qualified</option>
                </select>
              </div>
            </div>

            <div className="lfd-presets">
              <button type="button" className="lfd-preset-btn" onClick={() => applyPreset(0, '17:00')}>
                Today 5 PM
              </button>
              <button
                type="button"
                className="lfd-preset-btn"
                style={{ fontWeight: 700, borderColor: '#6ee7b7', background: '#ecfdf5', color: '#047857' }}
                onClick={() => applyPreset(1, '11:00')}
              >
                Tomorrow 11 AM
              </button>
              <button type="button" className="lfd-preset-btn" onClick={() => applyPreset(1, '16:00')}>
                Tomorrow 4 PM
              </button>
              <button type="button" className="lfd-preset-btn" onClick={() => applyPreset(2, '11:00')}>
                +2 Days
              </button>
              <button type="button" className="lfd-preset-btn" onClick={() => applyPreset(3, '11:00')}>
                +3 Days
              </button>
              <button type="button" className="lfd-preset-btn" onClick={() => applyPreset(7, '11:00')}>
                +7 Days
              </button>
              {nextFollowUpDate && (
                <button
                  type="button"
                  className="lfd-preset-btn"
                  style={{ color: '#dc2626', borderColor: '#fca5a5', background: '#fef2f2' }}
                  onClick={() => setNextFollowUpDate('')}
                >
                  Clear Date
                </button>
              )}
            </div>

            <div className="lfd-grid-2">
              <div className="lfd-field">
                <label htmlFor="lfd-date">Next / Next-Day Follow-up Date</label>
                <input
                  id="lfd-date"
                  type="date"
                  value={nextFollowUpDate}
                  onChange={(e) => setNextFollowUpDate(e.target.value)}
                />
              </div>
              <div className="lfd-field">
                <label htmlFor="lfd-time">Time (AM/PM)</label>
                <input
                  id="lfd-time"
                  type="time"
                  value={nextFollowUpTime}
                  onChange={(e) => setNextFollowUpTime(e.target.value)}
                  disabled={!nextFollowUpDate}
                />
              </div>
            </div>

            {nextFollowUpDate && (
              <div style={{ fontSize: 12, color: '#047857', background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 8, padding: '6px 10px', marginBottom: 10, fontWeight: 600 }}>
                Next Call Scheduled: {dayjs(nextFollowUpDate).format('DD MMM YYYY')} at {formatTime12h(nextFollowUpTime || '11:00')}
              </div>
            )}

            {nextFollowUpDate && followUps.some((f) => ['scheduled', 'pending', 'overdue'].includes(f.status)) && (
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  color: '#64748b',
                  marginBottom: 12,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={completePrevious}
                  onChange={(e) => setCompletePrevious(e.target.checked)}
                />
                Mark previous open follow-ups as completed
              </label>
            )}

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="lfd-submit-btn" disabled={saving} style={{ flex: 1, minWidth: 160 }}>
                <FiSend size={14} />
                {saving ? 'Saving...' : nextFollowUpDate ? 'Save & Schedule Follow-up' : 'Save Remark'}
              </button>
              {!nextFollowUpDate && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
                    const noteText = content.trim() || `${OUTCOMES.find((o) => o.id === outcome)?.label || 'Follow-up'} — call tomorrow`;
                    setSaving(true);
                    setError('');
                    try {
                      const res = await salesService.addLeadNote(activeLead._id, {
                        content: noteText,
                        type: OUTCOMES.find((o) => o.id === outcome)?.remarkType || 'call',
                        remarkType: OUTCOMES.find((o) => o.id === outcome)?.remarkType || 'call',
                        outcome,
                        status: status || undefined,
                        leadTemperature: temperature || undefined,
                        nextFollowUpDate: tomorrow,
                        nextFollowUpTime: '11:00',
                        createFollowUpTask: true,
                        completePreviousPending: true,
                      });
                      if (res?.data?.data) {
                        setDetail(res.data.data);
                        onLeadUpdated?.(res.data.data);
                      }
                      setContent('');
                      toast.success('Saved & scheduled for Tomorrow 11:00 AM!');
                      await loadDrawerData(activeLead._id);
                    } catch (err) {
                      setError(err.response?.data?.message || 'Failed to save quick follow-up.');
                    } finally {
                      setSaving(false);
                    }
                  }}
                  style={{
                    padding: '10px 14px',
                    borderRadius: 10,
                    border: '1px solid #c7d2fe',
                    background: '#eef2ff',
                    color: '#4338ca',
                    fontSize: 12.5,
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Save &amp; Kal 11 AM
                </button>
              )}
            </div>
          </form>

          {/* Combined Follow-up & Remark Timeline */}
          <div className="lfd-card">
            <div className="lfd-card-title">
              <span>Follow-up &amp; Remark Timeline ({timelineItems.length})</span>
              <FiCalendar size={14} />
            </div>

            {loading ? (
              <div className="lfd-empty">Loading history...</div>
            ) : timelineItems.length === 0 ? (
              <div className="lfd-empty">No remarks or follow-ups yet. Add your first update above.</div>
            ) : (
              <div className="lfd-timeline">
                {timelineItems.map((item) => {
                  const isPending = item.kind === 'followup' && ['scheduled', 'pending', 'overdue'].includes(item.status);
                  const isOverdue = isPending && item.date && dayjs(item.date).format('YYYY-MM-DD') < todayStr;
                  const cls = item.kind === 'remark'
                    ? 'is-remark'
                    : item.status === 'completed'
                      ? 'is-completed'
                      : isOverdue
                        ? 'is-overdue'
                        : '';
                  return (
                    <div key={item.id} className={`lfd-timeline-item ${cls}`}>
                      <div className="lfd-item-head">
                        <span className="lfd-item-title" style={{ textTransform: 'capitalize' }}>
                          {item.title}
                        </span>
                        {isPending && (
                          <button
                            type="button"
                            className="lfd-done-btn"
                            disabled={completingId === item.rawId}
                            onClick={() => handleCompleteFollowUp(item.rawId)}
                          >
                            <FiCheckCircle size={12} />
                            {completingId === item.rawId ? 'Done...' : 'Mark Done'}
                          </button>
                        )}
                        {item.kind === 'followup' && item.status === 'completed' && (
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#059669' }}>✓ Completed</span>
                        )}
                      </div>
                      {item.content && <p className="lfd-item-content">{item.content}</p>}
                      {item.nextDate && (
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#1d4ed8', marginBottom: 4 }}>
                          <FiCalendar size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                          Next Call: {dayjs(item.nextDate).format('DD MMM YYYY')}
                          {item.nextTime ? ` at ${formatTime12h(item.nextTime)}` : ''}
                        </div>
                      )}
                      <div className="lfd-item-meta">
                        <span>
                          {item.date ? dayjs(item.date).format('DD MMM YYYY') : 'No date'}
                          {item.time ? ` • ${formatTime12h(item.time)}` : item.date && item.kind === 'remark' ? ` • ${dayjs(item.date).format('hh:mm A')}` : ''}
                        </span>
                        {isOverdue && <span style={{ color: '#dc2626', fontWeight: 700 }}>Overdue</span>}
                        {item.author && <span>by {item.author}</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
};

export default LeadFollowUpDrawer;
