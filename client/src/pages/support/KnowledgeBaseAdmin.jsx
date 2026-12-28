import { useCallback, useEffect, useState } from 'react';
import { FiBookOpen, FiExternalLink, FiPlus, FiRefreshCw, FiTrash2, FiEdit2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function KnowledgeBaseAdmin() {
  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Getting Started', summary: '', content: '', isPublished: true });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/kb');
      setArticles(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load knowledge base.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditingId(null);
    setForm({ title: '', category: 'Getting Started', summary: '', content: '', isPublished: true });
    setModalOpen(true);
  };

  const openEdit = (art) => {
    setEditingId(art._id);
    setForm({
      title: art.title,
      category: art.category || 'Getting Started',
      summary: art.summary || '',
      content: art.content || '',
      isPublished: Boolean(art.isPublished),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      toast.error('Title and article content are required.');
      return;
    }
    setSaving(true);
    try {
      const res = editingId ? await api.put(`/kb/${editingId}`, form) : await api.post('/kb', form);
      toast.success(res.data?.message || 'Article saved!');
      setModalOpen(false);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save article.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (art) => {
    if (!window.confirm(`Delete article "${art.title}"?`)) return;
    try {
      await api.delete(`/kb/${art._id}`);
      toast.success('Article deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete article.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiBookOpen /> Knowledge Base &amp; Help Wiki</h1>
          <p className="pro-hero-sub">Publish self-service FAQs, setup guides &amp; SOPs on your public /kb portal to deflect tickets.</p>
        </div>
        <div className="pro-actions">
          <a href="/kb" target="_blank" rel="noreferrer" className="pro-btn pro-btn-ghost"><FiExternalLink /> Public Wiki</a>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={openNew}><FiPlus /> New Article</button>
        </div>
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading articles...</div>
        ) : articles.length === 0 ? (
          <div className="pro-empty">No articles published yet. Create your first help guide.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Title</th><th>Category</th><th>Status</th><th>Views</th><th>Helpful</th><th>Updated</th><th>Actions</th></tr></thead>
              <tbody>
                {articles.map((a) => (
                  <tr key={a._id}>
                    <td><strong>{a.title}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>/kb?article={a.slug}</div></td>
                    <td><span className="pro-badge indigo">{a.category}</span></td>
                    <td><span className={`pro-badge ${a.isPublished ? 'green' : 'slate'}`}>{a.isPublished ? 'published' : 'draft'}</span></td>
                    <td>{a.views || 0}</td>
                    <td>👍 {a.helpfulYes || 0} / 👎 {a.helpfulNo || 0}</td>
                    <td>{formatDate(a.updatedAt)}</td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => openEdit(a)}><FiEdit2 /></button>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => handleDelete(a)}><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="pro-modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSave}>
            <div className="pro-modal-head">
              <h3>{editingId ? 'Edit KB Article' : 'New KB Article'}</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setModalOpen(false)}><FiX /></button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label>Title *<input className="pro-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <label>Category<input className="pro-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
              <label>Short Summary<input className="pro-input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></label>
              <label>Article Content *<textarea className="pro-textarea" rows={7} required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={form.isPublished} onChange={(e) => setForm({ ...form, isPublished: e.target.checked })} /> Publish on public /kb wiki
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Article'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
