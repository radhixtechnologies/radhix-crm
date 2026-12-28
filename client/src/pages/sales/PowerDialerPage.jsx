import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  FiPhone,
  FiPhoneCall,
  FiSkipForward,
  FiCheckCircle,
  FiClock,
  FiRefreshCw,
  FiExternalLink,
  FiCalendar,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { salesService } from '../../services/salesService';
import VoiceRemarkButton from '../../components/Sales/VoiceRemarkButton';
import { formatCurrency, formatTime12h } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const DISPOSITIONS = [
  { id: 'connected', label: 'Connected', remarkType: 'call', defaultStatus: 'contacted' },
  { id: 'interested', label: 'Interested', remarkType: 'remark', defaultStatus: 'qualified' },
  { id: 'callback', label: 'Callback Asked', remarkType: 'call', defaultStatus: 'contacted' },
  { id: 'no_answer', label: 'No Answer', remarkType: 'call', defaultStatus: '' },
  { id: 'whatsapp', label: 'WhatsApp Sent', remarkType: 'whatsapp', defaultStatus: '' },
  { id: 'not_interested', label: 'Not Interested', remarkType: 'remark', defaultStatus: 'lost' },
];

const cleanWaPhone = (raw = '') => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.length === 10 ? `91${digits}` : digits;
};

export default function PowerDialerPage() {
  const [queueMode, setQueueMode] = useState('due');
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);

  const [disposition, setDisposition] = useState('connected');
  const [remark, setRemark] = useState('');
  const [temperature, setTemperature] = useState('');
  const [nextDate, setNextDate] = useState(dayjs().add(1, 'day').format('YYYY-MM-DD'));
  const [nextTime, setNextTime] = useState('11:00');
  const [saving, setSaving] = useState(false);

  const [dialStartMs, setDialStartMs] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [stats, setStats] = useState({ called: 0, connected: 0, callbacks: 0, skipped: 0 });

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      const res = await salesService.getLeads(params);
      const list = Array.isArray(res?.data?.data) ? res.data.data : [];
      const active = list.filter((l) => !['converted', 'lost'].includes(l.status) && l.phone);
      const todayStr = dayjs().format('YYYY-MM-DD');

      const sorted =
        queueMode === 'due'
          ? active
              .filter((l) => l.followUpDate && dayjs(l.followUpDate).format('YYYY-MM-DD') <= todayStr)
              .sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate))
          : active;

      setLeads(sorted.length > 0 || queueMode !== 'due' ? sorted : active);
      setIndex(0);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load dialer queue');
    } finally {
      setLoading(false);
    }
  }, [queueMode]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!dialStartMs) return undefined;
    const t = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - dialStartMs) / 1000));
    }, 1000);
    return () => clearInterval(t);
  }, [dialStartMs]);

  const currentLead = leads[index] || null;
  const waDigits = useMemo(() => cleanWaPhone(currentLead?.phone), [currentLead?.phone]);

  useEffect(() => {
    if (!currentLead) return;
    setTemperature(currentLead.leadTemperature || 'warm');
    setRemark('');
    setDisposition('connected');
    setDialStartMs(null);
    setElapsedSec(0);
  }, [currentLead]);

  const handleDialClick = () => {
    if (!currentLead?.phone) return;
    setDialStartMs(Date.now());
    setElapsedSec(0);
  };

  const handleSkip = () => {
    setStats((s) => ({ ...s, skipped: s.skipped + 1 }));
    setIndex((i) => (leads.length ? (i + 1) % leads.length : 0));
  };

  const handleSaveAndNext = async (e) => {
    e.preventDefault();
    if (!currentLead) return;
    const selected = DISPOSITIONS.find((d) => d.id === disposition) || DISPOSITIONS[0];
    const finalNote = remark.trim() || `${selected.label} via Power Dialer${elapsedSec > 0 ? ` (${elapsedSec}s call)` : ''}`;
    const shouldSchedule = Boolean(nextDate && disposition !== 'not_interested');

    setSaving(true);
    try {
      await salesService.addLeadNote(currentLead._id, {
        content: finalNote,
        type: selected.remarkType,
        remarkType: selected.remarkType,
        outcome: selected.id,
        status: selected.defaultStatus || undefined,
        leadTemperature: temperature || undefined,
        nextFollowUpDate: shouldSchedule ? nextDate : null,
        nextFollowUpTime: shouldSchedule ? nextTime || '11:00' : '',
        createFollowUpTask: shouldSchedule,
        completePreviousPending: shouldSchedule,
      });

      setStats((s) => ({
        ...s,
        called: s.called + 1,
        connected: s.connected + (['connected', 'interested', 'callback'].includes(disposition) ? 1 : 0),
        callbacks: s.callbacks + (shouldSchedule ? 1 : 0),
      }));
      toast.success(shouldSchedule ? `Saved & follow-up set for ${dayjs(nextDate).format('DD MMM')}` : 'Call disposition logged');

      setLeads((prev) => {
        const nextList = prev.filter((item) => item._id !== currentLead._id);
        setIndex((i) => (nextList.length ? i % nextList.length : 0));
        return nextList;
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save call log');
    } finally {
      setSaving(false);
    }
  };

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const lastNote = Array.isArray(currentLead?.notes) && currentLead.notes.length
    ? currentLead.notes[currentLead.notes.length - 1]
    : null;

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">
            <FiPhoneCall /> Power Dialer &amp; Call Queue
          </h1>
          <p className="pro-hero-sub">
            One-by-one calling queue with click-to-call, Hinglish voice notes, instant disposition &amp; next-day follow-up scheduling.
          </p>
        </div>
        <div className="pro-hero-actions">
          <button
            type="button"
            className={`pro-btn ${queueMode === 'due' ? 'pro-btn-primary' : 'pro-btn-ghost'}`}
            onClick={() => setQueueMode('due')}
          >
            <FiClock /> Due &amp; Overdue
          </button>
          <button
            type="button"
            className={`pro-btn ${queueMode === 'all' ? 'pro-btn-primary' : 'pro-btn-ghost'}`}
            onClick={() => setQueueMode('all')}
          >
            All Active Leads
          </button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadQueue} disabled={loading}>
            <FiRefreshCw /> Reload
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Remaining in Queue</span>
          <div className="pro-kpi-value">{leads.length}</div>
          <span className="pro-kpi-sub">{leads.length ? `Showing #${index + 1}` : 'All caught up'}</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiCheckCircle /> Calls Logged</span>
          <div className="pro-kpi-value">{stats.called}</div>
          <span className="pro-kpi-sub">This session</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiPhone /> Connected</span>
          <div className="pro-kpi-value" style={{ color: '#059669' }}>{stats.connected}</div>
          <span className="pro-kpi-sub">Interested / callback / answered</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiCalendar /> Follow-ups Scheduled</span>
          <div className="pro-kpi-value" style={{ color: '#4f46e5' }}>{stats.callbacks}</div>
          <span className="pro-kpi-sub">Skipped: {stats.skipped}</span>
        </div>
      </div>

      {loading ? (
        <div className="pro-card" style={{ textAlign: 'center', padding: 48, color: '#64748b' }}>
          Building your calling queue...
        </div>
      ) : !currentLead ? (
        <div className="pro-card" style={{ textAlign: 'center', padding: 48 }}>
          <h3 style={{ margin: '0 0 8px' }}>Queue Completed!</h3>
          <p style={{ color: '#64748b', marginBottom: 18 }}>
            No pending phone leads left in this view. Switch to All Active Leads or reload.
          </p>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setQueueMode('all')}>
            Load All Active Leads
          </button>
        </div>
      ) : (
        <div className="pro-grid-main-side">
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <span className="pro-badge pro-badge-primary" style={{ marginBottom: 8, display: 'inline-block' }}>
                  {currentLead.status?.toUpperCase()} · {currentLead.leadTemperature?.toUpperCase() || 'COLD'}
                </span>
                <h2 style={{ margin: 0, fontSize: 24 }}>{currentLead.name}</h2>
                <p style={{ margin: '4px 0 0', color: '#64748b', fontSize: 14 }}>
                  {currentLead.company || currentLead.source || 'Direct Lead'} · Value: <strong>{formatCurrency(currentLead.budget || currentLead.value || 0)}</strong>
                </p>
              </div>
              <Link to={`/sales/leads/${currentLead._id}`} className="pro-btn pro-btn-ghost pro-btn-sm">
                <FiExternalLink /> Open Full Lead
              </Link>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <a
                href={`tel:${currentLead.phone}`}
                onClick={handleDialClick}
                className="pro-btn pro-btn-emerald"
                style={{ fontSize: 15, padding: '12px 22px' }}
              >
                <FiPhoneCall /> Call {currentLead.phone}
              </a>
              {waDigits && (
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noreferrer"
                  className="pro-btn pro-btn-ghost"
                  style={{ color: '#15803d', borderColor: '#86efac' }}
                >
                  <FaWhatsapp /> WhatsApp
                </a>
              )}
              <button type="button" className="pro-btn pro-btn-ghost" onClick={handleSkip}>
                <FiSkipForward /> Skip Lead
              </button>
              {dialStartMs && (
                <span style={{ fontWeight: 800, color: '#4f46e5', fontSize: 14 }}>
                  Call Timer: {formatTimer(elapsedSec)}
                </span>
              )}
            </div>

            <div style={{ padding: 14, borderRadius: 12, background: 'var(--bg-subtle, #f8fafc)', border: '1px solid var(--border, #e2e8f0)' }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', marginBottom: 4 }}>
                Previous Remark / Scheduled Time
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--text-primary, #0f172a)' }}>
                {lastNote?.content || 'No remarks logged yet.'}
              </div>
              {currentLead.followUpDate && (
                <div style={{ fontSize: 12, color: '#4338ca', fontWeight: 600, marginTop: 6 }}>
                  Scheduled: {dayjs(currentLead.followUpDate).format('DD/MM/YYYY')} {formatTime12h(currentLead.followUpTime)}
                </div>
              )}
            </div>
          </div>

          <form className="pro-card" onSubmit={handleSaveAndNext} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>Log Call Disposition</h3>
              <VoiceRemarkButton
                compact
                onParsed={(parsed) => {
                  setRemark(parsed.content);
                  if (parsed.outcome && DISPOSITIONS.some((d) => d.id === parsed.outcome)) {
                    setDisposition(parsed.outcome);
                  }
                  if (parsed.temperature) setTemperature(parsed.temperature);
                  if (parsed.nextFollowUpDate) setNextDate(parsed.nextFollowUpDate);
                  if (parsed.nextFollowUpTime) setNextTime(parsed.nextFollowUpTime);
                }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              {DISPOSITIONS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDisposition(d.id)}
                  className={`pro-btn pro-btn-sm ${disposition === d.id ? 'pro-btn-primary' : 'pro-btn-ghost'}`}
                  style={{ justifyContent: 'center' }}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div>
              <label className="pro-label">Call Note / Hinglish Remark</label>
              <textarea
                rows={3}
                className="pro-textarea"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Type or click Voice Note e.g. Kal subah 11 baje demo call..."
              />
            </div>

            {disposition !== 'not_interested' && (
              <>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {[
                    { label: 'Today 5 PM', d: dayjs().format('YYYY-MM-DD'), t: '17:00' },
                    { label: 'Tomorrow 11 AM', d: dayjs().add(1, 'day').format('YYYY-MM-DD'), t: '11:00' },
                    { label: '+2 Days', d: dayjs().add(2, 'day').format('YYYY-MM-DD'), t: '11:00' },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="pro-btn pro-btn-ghost pro-btn-sm"
                      onClick={() => {
                        setNextDate(preset.d);
                        setNextTime(preset.t);
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div>
                    <label className="pro-label">Next Follow-up Date</label>
                    <input type="date" className="pro-input" value={nextDate} onChange={(e) => setNextDate(e.target.value)} />
                  </div>
                  <div>
                    <label className="pro-label">Time</label>
                    <input type="time" className="pro-input" value={nextTime} onChange={(e) => setNextTime(e.target.value)} />
                  </div>
                </div>
              </>
            )}

            <button type="submit" className="pro-btn pro-btn-primary" disabled={saving} style={{ padding: '12px 16px' }}>
              <FiCheckCircle /> {saving ? 'Saving...' : 'Save & Next Lead →'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
