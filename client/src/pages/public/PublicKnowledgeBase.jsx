import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api';

export default function PublicKnowledgeBase() {
  const [articles, setArticles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [voted, setVoted] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/kb/public', { params: { q: query || undefined, category: activeCategory !== 'all' ? activeCategory : undefined } });
      const list = res.data?.data?.articles || [];
      setArticles(list);
      setCategories(res.data?.data?.categories || []);
    } finally {
      setLoading(false);
    }
  }, [query, activeCategory]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const openArticle = async (slug) => {
    setVoted('');
    const res = await api.get(`/kb/public/${slug}`);
    setSelected(res.data?.data || null);
  };

  const vote = async (helpful) => {
    if (!selected) return;
    await api.post(`/kb/public/${selected.slug}/vote`, { helpful });
    setVoted(helpful ? 'Thanks — glad this helped!' : 'Thanks — we will improve this guide!');
  };

  return (
    <div style={{ minHeight: '100vh', background: '#f8fafc', fontFamily: 'system-ui, sans-serif', paddingBottom: 48 }}>
      <div style={{ background: 'linear-gradient(135deg,#312e81,#4f46e5)', color: '#fff', padding: '44px 20px', textAlign: 'center' }}>
        <h1 style={{ margin: '0 0 8px', fontSize: 30 }}>Help Center &amp; Knowledge Base</h1>
        <p style={{ margin: '0 auto 18px', maxWidth: 540, opacity: 0.9 }}>Search instant guides, tutorials &amp; FAQs.</p>
        <input
          value={query}
          onChange={(e) => { setSelected(null); setQuery(e.target.value); }}
          placeholder="Search help articles..."
          style={{ width: '100%', maxWidth: 520, padding: '12px 16px', borderRadius: 12, border: 'none', fontSize: 15 }}
        />
      </div>

      <div style={{ maxWidth: 960, margin: '24px auto', padding: '0 16px' }}>
        {selected ? (
          <div style={{ background: '#fff', borderRadius: 16, padding: 26, border: '1px solid #e2e8f0' }}>
            <button type="button" onClick={() => setSelected(null)} style={{ background: 'none', border: 'none', color: '#4f46e5', fontWeight: 700, cursor: 'pointer', marginBottom: 12 }}>
              ← Back to all articles
            </button>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#4f46e5' }}>{selected.category}</div>
            <h2 style={{ margin: '6px 0 12px', color: '#0f172a' }}>{selected.title}</h2>
            <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.75, color: '#334155', fontSize: 15 }}>{selected.content}</div>
            <hr style={{ margin: '24px 0', border: 'none', borderTop: '1px solid #e2e8f0' }} />
            {voted ? (
              <div style={{ color: '#059669', fontWeight: 700 }}>{voted}</div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 13.5, color: '#475569' }}>Was this article helpful?</span>
                <button type="button" onClick={() => vote(true)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>👍 Yes</button>
                <button type="button" onClick={() => vote(false)} style={{ padding: '6px 14px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>👎 No</button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
              <button type="button" onClick={() => setActiveCategory('all')} style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid #cbd5e1', background: activeCategory === 'all' ? '#4f46e5' : '#fff', color: activeCategory === 'all' ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600 }}>All</button>
              {categories.map((cat) => (
                <button key={cat} type="button" onClick={() => setActiveCategory(cat)} style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid #cbd5e1', background: activeCategory === cat ? '#4f46e5' : '#fff', color: activeCategory === cat ? '#fff' : '#334155', cursor: 'pointer', fontWeight: 600 }}>{cat}</button>
              ))}
            </div>
            {loading ? (
              <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>Loading guides...</div>
            ) : articles.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 48, background: '#fff', borderRadius: 16, border: '1px solid #e2e8f0', color: '#64748b' }}>
                No published articles yet. <Link to="/login">Sign in</Link> to publish articles.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                {articles.map((a) => (
                  <button
                    key={a.slug}
                    type="button"
                    onClick={() => openArticle(a.slug)}
                    style={{ textAlign: 'left', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18, cursor: 'pointer', display: 'grid', gap: 6 }}
                  >
                    <span style={{ fontSize: 11.5, fontWeight: 700, color: '#4f46e5' }}>{a.category}</span>
                    <strong style={{ fontSize: 16, color: '#0f172a' }}>{a.title}</strong>
                    <span style={{ fontSize: 13, color: '#64748b' }}>{a.summary || a.content.slice(0, 110)}</span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
