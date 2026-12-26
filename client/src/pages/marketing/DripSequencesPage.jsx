import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiTrash2, FiPause, FiPlay, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

export default function DripSequencesPage() {
  const [sequences, setSequences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    triggerStage: 'new',
    steps: [
      { dayOffset: 0, channel: 'whatsapp', subject: '', message: 'Namaste {{name}}, thank you for inquiring! When is a good time for a quick call?' },
      { dayOffset: 3, channel: 'email', subject: 'Following up on your inquiry', message: 'Hi {{name}}, sharing a quick case study and brochure for your review.' },
      { dayOffset: 7, channel: 'whatsapp', subject: '', message: 'Hi {{name}}, just checking if you have any questions before we close the slot.' },
    ],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/drip-sequences');
      setSequences(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load follow-up sequences.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.post('/drip-sequences', form);
      toast.success(res.data?.message || 'Drip sequence created!');
      setOpen(false);
      setForm({ ...form, name: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create sequence.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (seq) => {
    try {
      const res = await api.patch(`/drip-sequences/${seq._id}/toggle`);
      toast.success(res.data?.message || 'Status updated.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to toggle sequence.');
    }
  };

  const handleDelete = async (seq) => {
    if (!window.confirm(`Delete sequence "${seq.name}"?`)) return;
    try {
      await api.delete(`/drip-sequences/${seq._id}`);
      toast.success('Sequence deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete sequence.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Follow-Up Drip Sequences</h1>
          <p className="pro-hero-sub">Design Day 0 → Day 3 → Day 7 WhatsApp, Email &amp; Call Task cadences for every lead stage.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Sequence</button>
        </div>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading sequences...</div>
      ) : sequences.length === 0 ? (
        <div className="pro-card pro-empty">No drip sequences yet. Click &ldquo;New Sequence&rdquo; to automate follow-up templates.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          {sequences.map((seq) => (
            <div key={seq._id} className="pro-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 16 }}>{seq.name}</div>
                  <div style={{ fontSize: 12, color: '#64748b' }}>Stage: <strong>{seq.triggerStage}</strong> · {seq.steps?.length || 0} steps</div>
                </div>
                <span className={`pro-badge ${seq.isActive ? 'green' : 'slate'}`}>{seq.isActive ? 'Active' : 'Paused'}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {(seq.steps || []).map((st, idx) => (
                  <div key={idx} style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--surface, #f8fafc)', border: '1px solid var(--border, #e2e8f0)', fontSize: 12.5 }}>
                    <strong>Day {st.dayOffset}</strong> · <span style={{ textTransform: 'uppercase' }}>{st.channel}</span>
                    <div style={{ color: '#475569', marginTop: 2 }}>{st.message}</div>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => handleToggle(seq)}>
                  {seq.isActive ? <><FiPause /> Pause</> : <><FiPlay /> Activate</>}
                </button>
                <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(seq)}>
                  <FiTrash2 /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal isOpen={open} onClose={() => !saving && setOpen(false)} title="Create Follow-Up Sequence" size="lg">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
            <input className="form-input" required placeholder="Sequence Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <select className="form-select" value={form.triggerStage} onChange={(e) => setForm({ ...form, triggerStage: e.target.value })}>
              <option value="new">New Lead</option>
              <option value="contacted">Contacted</option>
              <option value="follow_up">Follow-up</option>
              <option value="qualified">Qualified</option>
              <option value="proposal">Proposal Sent</option>
              <option value="lost">Lost Re-engage</option>
            </select>
          </div>
          {form.steps.map((st, idx) => (
            <div key={idx} style={{ padding: 12, borderRadius: 10, border: '1px solid var(--border, #e2e8f0)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <input className="form-input" type="number" min="0" value={st.dayOffset} onChange={(e) => setForm((p) => ({ ...p, steps: p.steps.map((s, i) => (i === idx ? { ...s, dayOffset: e.target.value } : s)) }))} style={{ width: 90 }} placeholder="Day" />
                <select className="form-select" value={st.channel} onChange={(e) => setForm((p) => ({ ...p, steps: p.steps.map((s, i) => (i === idx ? { ...s, channel: e.target.value } : s)) }))} style={{ width: 150 }}>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="email">Email</option>
                  <option value="call_task">Call Task</option>
                </select>
                {st.channel === 'email' && (
                  <input className="form-input" placeholder="Email subject" value={st.subject} onChange={(e) => setForm((p) => ({ ...p, steps: p.steps.map((s, i) => (i === idx ? { ...s, subject: e.target.value } : s)) }))} style={{ flex: 1 }} />
                )}
              </div>
              <textarea className="form-input" rows={2} required value={st.message} onChange={(e) => setForm((p) => ({ ...p, steps: p.steps.map((s, i) => (i === idx ? { ...s, message: e.target.value } : s)) }))} />
            </div>
          ))}
          <button type="button" className="btn btn-secondary" onClick={() => setForm((p) => ({ ...p, steps: [...p.steps, { dayOffset: 10, channel: 'whatsapp', subject: '', message: '' }] }))}>
            + Add Step
          </button>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Create Sequence'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
