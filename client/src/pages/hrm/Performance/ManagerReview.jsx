import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { hrmService } from '../../../services/hrmService';
import '../../../styles/hrm/performance.css';

const ManagerReview = ({ reviewId }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const targetReviewId = reviewId || id;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [form, setForm] = useState({ strengths: '', weaknesses: '', achievements: '', rating: 3 });

  const submit = async () => {
    if (!targetReviewId) {
      setError('Review ID is missing.');
      return;
    }
    try {
      setError('');
      setSuccess('');
      setSaving(true);
      await hrmService.submitManagerAssessment(targetReviewId, {
        managerReview: { ...form, overallRating: form.rating },
      });
      setSuccess('Manager review submitted successfully.');
    } catch (e) {
      setError(e?.response?.data?.message || e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>Manager Review</h1>
        <button type="button" onClick={() => navigate('/hrm/performance')} style={{ marginLeft: 'auto' }}>
          Back to Performance
        </button>
      </div>
      {error && <div className="error-text">{error}</div>}
      {success && <div style={{ color: '#15803d', background: '#f0fdf4', padding: '10px 12px', borderRadius: 8, marginBottom: 12 }}>{success}</div>}
      <div className="form-grid">
        <div className="full">
          <label>Strengths</label>
          <textarea value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} />
        </div>
        <div className="full">
          <label>Weaknesses</label>
          <textarea value={form.weaknesses} onChange={(e) => setForm({ ...form, weaknesses: e.target.value })} />
        </div>
        <div className="full">
          <label>Achievements</label>
          <textarea value={form.achievements} onChange={(e) => setForm({ ...form, achievements: e.target.value })} />
        </div>
        <div>
          <label>Rating</label>
          <input type="number" min={1} max={5} value={form.rating} onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })} />
        </div>
      </div>
      <button onClick={submit} disabled={saving || !targetReviewId}>{saving ? 'Submitting...' : 'Submit'}</button>
    </div>
  );
};

export default ManagerReview;


