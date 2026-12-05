import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { hrmService } from '../../../services/hrmService';
import { employeeService } from '../../../services/employeeService';
import '../../../styles/hrm/onboarding.css';

const OnboardingDashboard = ({ employeeId: propEmployeeId }) => {
  const { employeeId: paramEmployeeId } = useParams();
  const [resolvedEmployeeId, setResolvedEmployeeId] = useState(propEmployeeId || paramEmployeeId || '');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tasks, setTasks] = useState([]);
  const [checklistTasks, setChecklistTasks] = useState([]);

  useEffect(() => {
    const incoming = propEmployeeId || paramEmployeeId;
    if (incoming) {
      setResolvedEmployeeId(incoming);
    } else {
      employeeService.getMyProfile()
        .then((res) => {
          const id = res.data?.data?._id;
          if (id) setResolvedEmployeeId(id);
          else setLoading(false);
        })
        .catch(() => setLoading(false));
    }
  }, [propEmployeeId, paramEmployeeId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [tasksRes, checklistRes] = await Promise.all([
        hrmService.getOnboardingTasks(resolvedEmployeeId),
        hrmService.getNewHireChecklist(resolvedEmployeeId),
      ]);
      setTasks(tasksRes.data.data || []);
      const rawChecklist = checklistRes.data?.data;
      const items = Array.isArray(rawChecklist) ? rawChecklist : (rawChecklist?.tasks || []);
      setChecklistTasks(items);
    } catch (e) {
      setError(e?.response?.data?.message || e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (resolvedEmployeeId) fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedEmployeeId]);

  if (loading) return <div className="page-container">Loading onboarding...</div>;
  if (error) return <div className="page-container">Error: {error}</div>;

  return (
    <div className="page-container">
      <div className="page-header">
        <h1>Onboarding Dashboard</h1>
      </div>

      <div className="section two-col">
        <div>
          <h2>Tasks</h2>
          <div className="simple-table">
            <div className="table-header">
              <div>Title</div>
              <div>Status</div>
              <div>Due</div>
            </div>
            {tasks.length === 0 ? (
              <div style={{ padding: '12px', color: '#6b7280', fontSize: '13px' }}>No onboarding tasks assigned yet.</div>
            ) : tasks.map((t) => (
              <div className="table-row" key={t._id}>
                <div>{t.title}</div>
                <div>{t.status}</div>
                <div>{t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '-'}</div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2>Checklist</h2>
          <ul>
            {checklistTasks.length === 0 ? (
              <li style={{ color: '#6b7280' }}>No checklist items yet.</li>
            ) : checklistTasks.map((c, idx) => (
              <li key={c?._id || idx}>
                {typeof c === 'string' ? c : `${c.title || 'Task'} — ${c.status || 'pending'}`}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};

export default OnboardingDashboard;


