import { useCallback, useEffect, useState } from 'react';
import { FiAward, FiBookOpen, FiPlus, FiRefreshCw, FiPrinter, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function LmsHubPage() {
  const [data, setData] = useState({ courses: [], myAttempts: [] });
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [activeCourse, setActiveCourse] = useState(null);
  const [answers, setAnswers] = useState({});
  const [form, setForm] = useState({
    title: '',
    category: 'Onboarding',
    summary: '',
    content: '',
    passingPercent: 60,
    qPrompt: 'What is our #1 CRM follow-up SLA?',
    qOptions: 'Within 15 minutes, Next week, Never',
    qCorrect: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/hrm/lms');
      setData(res.data?.data || { courses: [], myAttempts: [] });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load LMS.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const createCourse = async (e) => {
    e.preventDefault();
    const opts = form.qOptions.split(',').map((s) => s.trim()).filter(Boolean);
    const questions = form.qPrompt.trim() && opts.length >= 2
      ? [{ prompt: form.qPrompt.trim(), options: opts, correctIndex: Number(form.qCorrect) || 0 }]
      : [];
    try {
      const res = await api.post('/hrm/lms', {
        title: form.title,
        category: form.category,
        summary: form.summary,
        content: form.content,
        passingPercent: Number(form.passingPercent) || 60,
        questions,
      });
      toast.success(res.data?.message || 'Course published!');
      setShowCreate(false);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create course.');
    }
  };

  const submitQuiz = async (e) => {
    e.preventDefault();
    if (!activeCourse) return;
    const answerList = (activeCourse.questions || []).map((_, idx) => answers[idx] ?? -1);
    try {
      const res = await api.post(`/hrm/lms/${activeCourse._id}/submit`, { answers: answerList });
      toast.success(res.data?.message || 'Quiz submitted!');
      setActiveCourse(null);
      setAnswers({});
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Submission failed.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiBookOpen /> Employee LMS &amp; Certificates</h1>
          <p className="pro-hero-sub">Internal onboarding modules, graded quizzes &amp; printable completion certificates.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowCreate(true)}><FiPlus /> Create Course</button>
        </div>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          <h2 style={{ margin: '0 0 12px', fontSize: 16 }}>Training Courses</h2>
          {loading ? <div className="pro-empty">Loading courses...</div> : data.courses.length === 0 ? (
            <div className="pro-empty">No courses created yet. Add your first onboarding quiz.</div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {data.courses.map((c) => (
                <div key={c._id} className="pro-kpi" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <strong>{c.title}</strong>
                    <div style={{ fontSize: 12, opacity: 0.72 }}>{c.category} · {(c.questions || []).length} quiz Qs · Pass {c.passingPercent}%</div>
                  </div>
                  <div style={{ display: 'inline-flex', gap: 6 }}>
                    <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => { setAnswers({}); setActiveCourse(c); }}>Start &amp; Take Quiz</button>
                    <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete "${c.title}"?`)) return; try { await api.delete(`/hrm/lms/${c._id}`); toast.success(`Deleted "${c.title}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pro-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 6 }}><FiAward /> My Certificates</h2>
            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => window.print()}><FiPrinter /> Print</button>
          </div>
          {data.myAttempts.length === 0 ? (
            <div className="pro-empty">Complete a course quiz to earn your certificate.</div>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {data.myAttempts.map((a) => (
                <div key={a._id} className="pro-kpi" style={{ gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{a.course?.title || 'Course'}</strong>
                    <span className={`pro-badge ${a.passed ? 'green' : 'red'}`}>{a.scorePercent}% {a.passed ? 'PASS' : 'RETRY'}</span>
                  </div>
                  <div style={{ fontSize: 12, opacity: 0.72 }}>{formatDate(a.completedAt)} {a.certificateCode ? `· Certificate: ${a.certificateCode}` : ''}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {showCreate && (
        <div className="pro-modal-backdrop" onClick={() => setShowCreate(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={createCourse}>
            <div className="pro-modal-head"><h3>Create LMS Course &amp; Quiz</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowCreate(false)}><FiX /></button></div>
            <div style={{ display: 'grid', gap: 10 }}>
              <label className="pro-field">Course Title *<input className="pro-input" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <div className="pro-form-grid">
                <label className="pro-field">Category<input className="pro-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                <label className="pro-field">Passing %<input className="pro-input" type="number" min="10" max="100" value={form.passingPercent} onChange={(e) => setForm({ ...form, passingPercent: e.target.value })} /></label>
              </div>
              <label className="pro-field">Lesson Notes / Summary<textarea className="pro-textarea" rows={3} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></label>
              <label className="pro-field">Quiz Question<input className="pro-input" value={form.qPrompt} onChange={(e) => setForm({ ...form, qPrompt: e.target.value })} /></label>
              <label className="pro-field">Options (comma-separated)<input className="pro-input" value={form.qOptions} onChange={(e) => setForm({ ...form, qOptions: e.target.value })} /></label>
              <label className="pro-field">Correct Option Index (0 = first)<input className="pro-input" type="number" min="0" value={form.qCorrect} onChange={(e) => setForm({ ...form, qCorrect: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowCreate(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Publish Course</button>
            </div>
          </form>
        </div>
      )}

      {activeCourse && (
        <div className="pro-modal-backdrop" onClick={() => setActiveCourse(null)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={submitQuiz}>
            <div className="pro-modal-head"><h3>{activeCourse.title}</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setActiveCourse(null)}><FiX /></button></div>
            {activeCourse.content && <div style={{ padding: 12, borderRadius: 10, background: 'rgba(148,163,184,0.1)', marginBottom: 14, fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{activeCourse.content}</div>}
            <div style={{ display: 'grid', gap: 12 }}>
              {(activeCourse.questions || []).map((q, qIdx) => (
                <div key={q._id || qIdx} style={{ display: 'grid', gap: 6 }}>
                  <strong>Q{qIdx + 1}. {q.prompt}</strong>
                  {(q.options || []).map((opt, optIdx) => (
                    <label key={optIdx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                      <input type="radio" name={`q_${qIdx}`} checked={answers[qIdx] === optIdx} onChange={() => setAnswers((p) => ({ ...p, [qIdx]: optIdx }))} />
                      {opt}
                    </label>
                  ))}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setActiveCourse(null)}>Close</button>
              <button type="submit" className="pro-btn pro-btn-primary">Submit Quiz</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
