import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../services/api';

export default function PublicMeetingBooking() {
  const { slug } = useParams();
  const [link, setLink] = useState(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ guestName: '', guestEmail: '', guestPhone: '', date: new Date().toISOString().slice(0, 10), slotTime: '', notes: '' });
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/meeting-scheduler/public/${slug}`)
      .then((res) => {
        const d = res.data?.data;
        setLink(d);
        if (d?.availableSlots?.[0]) setForm((p) => ({ ...p, slotTime: d.availableSlots[0] }));
      })
      .catch(() => setError('This booking link is inactive or does not exist.'))
      .finally(() => setLoading(false));
  }, [slug]);

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/meeting-scheduler/public/${slug}/book`, form);
      setDone(res.data?.message || 'Booking confirmed!');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not confirm booking.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui' }}>Loading scheduler...</div>;
  if (!link) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui', padding: 24 }}>{error}</div>;

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg,#eef2ff,#f8fafc)', display: 'grid', placeItems: 'center', padding: 20, fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ width: '100%', maxWidth: 620, background: '#fff', borderRadius: 20, padding: 28, boxShadow: '0 20px 45px rgba(15,23,42,.08)', border: '1px solid #e2e8f0' }}>
        {done ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 42 }}>📅</div>
            <h2 style={{ color: '#0f172a' }}>Call Scheduled!</h2>
            <p style={{ color: '#475569' }}>{done}</p>
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h1 style={{ margin: 0, fontSize: 24, color: '#0f172a' }}>{link.title}</h1>
            <p style={{ margin: '0 0 8px', color: '#64748b', fontSize: 14 }}>
              Host: <strong>{link.owner?.name || 'Team'}</strong> · {link.durationMinutes} mins · {link.meetingMode?.replace('_', ' ')}
            </p>
            {error && <div style={{ color: '#dc2626', fontSize: 13 }}>{error}</div>}
            <input required placeholder="Your Name *" value={form.guestName} onChange={(e) => setForm({ ...form, guestName: e.target.value })} style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1' }} />
            <input required placeholder="Mobile Number *" value={form.guestPhone} onChange={(e) => setForm({ ...form, guestPhone: e.target.value })} style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1' }} />
            <input type="email" placeholder="Email Address" value={form.guestEmail} onChange={(e) => setForm({ ...form, guestEmail: e.target.value })} style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1' }} />
            <input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1' }} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {(link.availableSlots || []).map((slot) => (
                <button key={slot} type="button" onClick={() => setForm({ ...form, slotTime: slot })} style={{ padding: '8px 14px', borderRadius: 8, border: form.slotTime === slot ? '2px solid #4f46e5' : '1px solid #cbd5e1', background: form.slotTime === slot ? '#eef2ff' : '#fff', fontWeight: 700, cursor: 'pointer' }}>
                  {slot}
                </button>
              ))}
            </div>
            <textarea rows={2} placeholder="Agenda / notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} style={{ padding: 11, borderRadius: 10, border: '1px solid #cbd5e1' }} />
            <button type="submit" disabled={submitting} style={{ padding: 13, borderRadius: 10, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
              {submitting ? 'Booking...' : 'Confirm Slot'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
