import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import api from '../../services/api';

export default function PublicSurveyPage() {
  const { token } = useParams();
  const [survey, setSurvey] = useState(null);
  const [score, setScore] = useState(null);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.get(`/customer-success/public/${token}`)
      .then((res) => {
        const d = res.data?.data;
        setSurvey(d);
        if (d?.status === 'submitted') setDone(true);
      })
      .catch(() => setError('This feedback link is invalid or has expired.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (score === null) {
      setError('Please pick a score before submitting.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/customer-success/public/${token}/submit`, { score, comment });
      setDone(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'Unable to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui' }}>Loading feedback form...</div>;
  if (!survey) return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', fontFamily: 'system-ui', padding: 24 }}>{error}</div>;

  const scale = survey.type === 'csat' ? [1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  return (
    <div style={{ minHeight: '100vh', background: 'linear-gradient(135deg,#eef2ff,#f8fafc)', display: 'grid', placeItems: 'center', padding: 20, fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ width: '100%', maxWidth: 560, background: '#fff', borderRadius: 20, padding: 28, boxShadow: '0 20px 45px rgba(15,23,42,.08)', border: '1px solid #e2e8f0' }}>
        {done ? (
          <div style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 44 }}>🙏</div>
            <h2 style={{ color: '#0f172a', marginBottom: 6 }}>Thank you, {survey.recipientName}!</h2>
            <p style={{ color: '#475569', margin: 0 }}>Your feedback helps us serve you even better.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase' }}>{survey.type} Feedback</div>
            <h1 style={{ margin: 0, fontSize: 22, color: '#0f172a' }}>{survey.title}</h1>
            <p style={{ margin: 0, fontSize: 13.5, color: '#64748b' }}>Hi {survey.recipientName}, tap a rating below:</p>
            {error && <div style={{ color: '#dc2626', fontSize: 13 }}>{error}</div>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {scale.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setScore(n)}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    fontWeight: 800,
                    border: score === n ? '2px solid #4f46e5' : '1px solid #cbd5e1',
                    background: score === n ? '#4f46e5' : '#fff',
                    color: score === n ? '#fff' : '#0f172a',
                    cursor: 'pointer',
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Any suggestion or comment (optional)"
              style={{ padding: 12, borderRadius: 10, border: '1px solid #cbd5e1', fontFamily: 'inherit' }}
            />
            <button type="submit" disabled={submitting} style={{ padding: 13, borderRadius: 10, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}>
              {submitting ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
