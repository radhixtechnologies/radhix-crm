import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiCopy, FiExternalLink, FiTrash2, FiCalendar, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

export default function MeetingLinksHub() {
  const [links, setLinks] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', slug: '', description: '', durationMinutes: 30, meetingMode: 'google_meet', meetingUrl: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/meeting-scheduler');
      setLinks(res.data?.data?.links || []);
      setBookings(res.data?.data?.bookings || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load meeting links.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/meeting-scheduler', form);
      toast.success(res.data?.message || 'Booking link created!');
      setOpen(false);
      setForm({ title: '', slug: '', description: '', durationMinutes: 30, meetingMode: 'google_meet', meetingUrl: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create link.');
    }
  };

  const handleDelete = async (link) => {
    if (!window.confirm(`Delete booking link "${link.title}"?`)) return;
    try {
      await api.delete(`/meeting-scheduler/${link._id}`);
      toast.success('Link removed.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete link.');
    }
  };

  const copy = (slug) => {
    const url = `${window.location.origin}/meet/${slug}`;
    navigator.clipboard?.writeText(url).then(() => toast.success(`Copied: ${url}`), () => toast.info(url));
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Meeting Scheduler (Booking Links)</h1>
          <p className="pro-hero-sub">Share public /meet/ links so prospects pick a call slot — auto-creates a CRM Lead on booking.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> New Link</button>
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 12px', fontSize: 15 }}>Your Booking Links</h3>
        {loading ? <div className="pro-empty">Loading...</div> : links.length === 0 ? <div className="pro-empty">No booking links yet.</div> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            {links.map((l) => (
              <div key={l._id} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--border,#e2e8f0)', background: 'var(--surface,#f8fafc)' }}>
                <div style={{ fontWeight: 800 }}>{l.title}</div>
                <div style={{ fontSize: 12, color: '#64748b', margin: '4px 0' }}>{l.durationMinutes} min · {l.meetingMode.replace('_', ' ')} · {l.bookingsCount || 0} bookings</div>
                <code style={{ fontSize: 11.5 }}>/meet/{l.slug}</code>
                <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                  <button type="button" className="pro-btn pro-btn-ghost" onClick={() => copy(l.slug)}><FiCopy /> Copy</button>
                  <a className="pro-btn pro-btn-ghost" href={`/meet/${l.slug}`} target="_blank" rel="noreferrer"><FiExternalLink /> Open</a>
                  <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(l)}><FiTrash2 /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pro-card">
        <h3 style={{ margin: '0 0 12px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 6 }}><FiCalendar /> Recent Booked Calls</h3>
        {bookings.length === 0 ? <div className="pro-empty">No bookings received yet.</div> : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Guest</th><th>Phone</th><th>Link</th><th>Date</th><th>Slot</th><th>Status</th></tr></thead>
              <tbody>
                {bookings.map((b) => (
                  <tr key={b._id}>
                    <td style={{ fontWeight: 700 }}>{b.guestName}</td>
                    <td>{b.guestPhone}</td>
                    <td>{b.meetingLink?.title || '-'}</td>
                    <td>{b.date}</td>
                    <td>{b.slotTime}</td>
                    <td><span className="pro-badge green">{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={open} onClose={() => setOpen(false)} title="Create Booking Link" size="md">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input className="form-input" required placeholder="Meeting Title (e.g., 30-Min CRM Demo) *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <input className="form-input" placeholder="Custom slug (e.g., demo-call)" value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <select className="form-select" value={form.meetingMode} onChange={(e) => setForm({ ...form, meetingMode: e.target.value })}>
              <option value="google_meet">Google Meet</option>
              <option value="zoom">Zoom</option>
              <option value="phone">Phone Call</option>
              <option value="office">In-Office Visit</option>
            </select>
            <input className="form-input" type="number" min="10" max="240" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} placeholder="Minutes" />
          </div>
          <textarea className="form-input" rows={2} placeholder="Short description for guests..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create Link</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
