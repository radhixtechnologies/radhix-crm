import { useCallback, useState, useEffect } from 'react';
import { employeeService } from '../../../services/employeeService';

import '../../../styles/forms.css';

const TasksTab = ({ employeeId }) => {
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchTasks = useCallback(async () => {
    try {
      setLoading(true);
      const response = await employeeService.getTasks();
      if (response.data.success) {
        const empTasks = response.data.data.filter(t => t.assignedTo?._id === employeeId);
        setTasks(empTasks);
      }
    } catch (error) {
      console.error('Error fetching tasks:', error);
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (employeeId) {
      fetchTasks();
    }
  }, [employeeId, fetchTasks]);

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '40px' }}>Loading tasks...</div>;
  }

  return (
    <div className="tasks-tab">
      <div className="card">
        <h3 className="card-title">Assigned Tasks</h3>
        {tasks.length > 0 ? (
          <div style={{ display: 'grid', gap: '10px' }}>
            {tasks.map((task) => (
              <div
                key={task._id}
                style={{
                  padding: '12px 14px',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: '10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary, #0f172a)' }}>{task.title || 'Untitled task'}</div>
                  {task.description && (
                    <div style={{ fontSize: '12.5px', color: 'var(--text-secondary, #64748b)', marginTop: '2px' }}>
                      {task.description}
                    </div>
                  )}
                </div>
                <span style={{ fontSize: '12px', fontWeight: 600, textTransform: 'capitalize', color: 'var(--primary-color, #4f46e5)' }}>
                  {task.status || 'pending'}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-secondary)' }}>
            No tasks assigned
          </div>
        )}
      </div>
    </div>
  );
};

export default TasksTab;

