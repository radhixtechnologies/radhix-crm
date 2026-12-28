import { useCallback, useEffect, useState } from 'react';
import { FiCalendar, FiPlus, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const STATUS_BADGE = { draft: 'slate', approved: 'sky', scheduled: 'indigo', published: 'green' };

export default function SocialCalendarPage() {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({
    title: '',
    platform: 'instagram',
    campaignTag: '',
    caption: '',
    hashtags: '',
    scheduledFor: new Date().toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/phase3/social-posts');
      setPosts(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load social calendar.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addPost = async (e) => {
    e.preventDefault();
    try {
      await api.post('/phase3/social-posts', form);
      toast.success('Post added to content calendar!');
      setForm({ ...form, title: '', campaignTag: '', caption: '', hashtags: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const setStatus = async (id, status) => {
    try {
      await api.patch(`/phase3/social-posts/${id}/status`, { status });
      toast.success(`Moved to ${status}.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const remove = async (id, title) => {
    if (!window.confirm(`Delete "${title}"?`)) return;
    try {
      await api.delete(`/phase3/social-posts/${id}`);
      toast.success('Post deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiCalendar style={{ color: '#ec4899' }} /> Social Media Content Calendar</h1>
          <p className="pro-hero-sub">Plan Instagram, LinkedIn, Facebook, YouTube &amp; X campaigns with approval workflow.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          {loading ? <div className="pro-empty">Loading schedule...</div> : !posts.length ? (
            <div className="pro-empty">No social posts scheduled yet. Draft your first post on the right!</div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {posts.map((p) => (
                <div key={p._id} className="pro-kpi" style={{ display: 'grid', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <div>
                      <strong>{p.title}</strong>{' '}
                      <span className="pro-badge sky">{p.platform}</span>{' '}
                      <span className={`pro-badge ${STATUS_BADGE[p.status] || 'slate'}`}>{p.status}</span>
                    </div>
                    <div style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                      <select className="pro-select" style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }} value={p.status} onChange={(e) => setStatus(p._id, e.target.value)}>
                        <option value="draft">Draft</option>
                        <option value="approved">Approved</option>
                        <option value="scheduled">Scheduled</option>
                        <option value="published">Published</option>
                      </select>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => remove(p._id, p.title)}><FiTrash2 /></button>
                    </div>
                  </div>
                  <div style={{ fontSize: 13 }}>{p.caption}</div>
                  {p.hashtags && <div style={{ fontSize: 12, color: '#4f46e5' }}>{p.hashtags}</div>}
                  <div style={{ fontSize: 11.5, opacity: 0.72 }}>Scheduled: {formatDate(p.scheduledFor)} {p.campaignTag ? `· Campaign: ${p.campaignTag}` : ''}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form className="pro-card" onSubmit={addPost} style={{ display: 'grid', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Schedule Post</h3>
          <input className="pro-input" required placeholder="Post Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="pro-form-grid">
            <select className="pro-select" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })}>
              <option value="instagram">Instagram</option>
              <option value="linkedin">LinkedIn</option>
              <option value="facebook">Facebook</option>
              <option value="youtube">YouTube</option>
              <option value="x">X / Twitter</option>
            </select>
            <input type="date" className="pro-input" value={form.scheduledFor} onChange={(e) => setForm({ ...form, scheduledFor: e.target.value })} />
          </div>
          <input className="pro-input" placeholder="Campaign Tag (optional)" value={form.campaignTag} onChange={(e) => setForm({ ...form, campaignTag: e.target.value })} />
          <textarea className="pro-textarea" required rows={4} placeholder="Caption / Post copy *" value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} />
          <input className="pro-input" placeholder="#hashtags" value={form.hashtags} onChange={(e) => setForm({ ...form, hashtags: e.target.value })} />
          <button type="submit" className="pro-btn pro-btn-primary">Add to Calendar</button>
        </form>
      </div>
    </div>
  );
}
