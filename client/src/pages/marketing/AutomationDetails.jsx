import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { FiArrowLeft, FiEdit2, FiPlay, FiPause, FiZap, FiTrash2 } from 'react-icons/fi';
import { marketingService } from '../../services/marketingService';
import Loader from '../../components/common/Loader';
import { formatDate, formatNumber } from '../../utils/format';
import '../../styles/marketing/automation.css';

const AutomationDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [automation, setAutomation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);

  const fetchAutomation = useCallback(async () => {
    try {
      setLoading(true);
      const res = await marketingService.getAutomation(id);
      if (res.data?.success) {
        setAutomation(res.data.data);
      }
    } catch (error) {
      console.error('Error loading automation details:', error);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchAutomation();
  }, [fetchAutomation]);

  const handleToggleStatus = async () => {
    if (!automation) return;
    const nextStatus = automation.status === 'active' ? 'paused' : 'active';
    try {
      setRunning(true);
      await marketingService.toggleAutomationStatus(id, nextStatus);
      await fetchAutomation();
    } catch (error) {
      alert(error.response?.data?.error?.message || error.response?.data?.message || 'Failed to update status');
    } finally {
      setRunning(false);
    }
  };

  const handleTest = async () => {
    try {
      setRunning(true);
      const res = await marketingService.testAutomation(id, { entityType: 'Lead' });
      alert(res.data?.message || 'Automation test completed.');
      await fetchAutomation();
    } catch (error) {
      alert(error.response?.data?.error?.message || error.response?.data?.message || 'Failed to test automation');
    } finally {
      setRunning(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this automation?')) return;
    try {
      setRunning(true);
      await marketingService.deleteAutomation(id);
      navigate('/marketing/automations');
    } catch (error) {
      alert(error.response?.data?.error?.message || error.response?.data?.message || 'Failed to delete automation');
      setRunning(false);
    }
  };

  if (loading) return <Loader />;
  if (!automation) {
    return (
      <div style={{ padding: '40px', textAlign: 'center' }}>
        <p>Automation not found.</p>
        <button className="btn btn-secondary" onClick={() => navigate('/marketing/automations')}>
          Back to Automations
        </button>
      </div>
    );
  }

  const metrics = automation.metrics || {};
  const history = Array.isArray(automation.executionHistory) ? [...automation.executionHistory].reverse() : [];

  return (
    <div style={{ padding: '24px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button className="btn btn-secondary" onClick={() => navigate('/marketing/automations')}>
            <FiArrowLeft /> Back
          </button>
          <div>
            <h1 style={{ margin: 0, fontSize: '22px' }}>{automation.name}</h1>
            <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: '13px' }}>
              Status: <strong style={{ textTransform: 'capitalize' }}>{automation.status}</strong> • Trigger: <strong>{automation.trigger?.type || 'manual'}</strong>
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button className="btn btn-secondary" onClick={handleToggleStatus} disabled={running}>
            {automation.status === 'active' ? <><FiPause /> Pause</> : <><FiPlay /> Activate</>}
          </button>
          <button className="btn btn-primary" onClick={handleTest} disabled={running}>
            <FiZap /> Run Test
          </button>
          <button className="btn btn-secondary" onClick={() => navigate(`/marketing/automations/${id}/edit`)} disabled={running}>
            <FiEdit2 /> Edit
          </button>
          <button className="btn btn-secondary" onClick={handleDelete} disabled={running} style={{ color: '#dc2626' }}>
            <FiTrash2 /> Delete
          </button>
        </div>
      </div>

      {automation.description && (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px', marginBottom: '20px', color: '#374151', fontSize: '14px' }}>
          {automation.description}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Total Executions</div>
          <div style={{ fontSize: '22px', fontWeight: 700 }}>{formatNumber(metrics.totalExecutions || 0)}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Successful</div>
          <div style={{ fontSize: '22px', fontWeight: 700, color: '#10b981' }}>{formatNumber(metrics.successfulExecutions || 0)}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Actions Configured</div>
          <div style={{ fontSize: '22px', fontWeight: 700 }}>{(automation.actions || []).length}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280' }}>Last Executed</div>
          <div style={{ fontSize: '14px', fontWeight: 600, marginTop: '6px' }}>{metrics.lastExecuted ? formatDate(metrics.lastExecuted) : 'Never'}</div>
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '20px' }}>
        <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px' }}>Execution History</h3>
        {history.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '13px', margin: 0 }}>No runs recorded yet. Click "Run Test" to simulate this workflow.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb', color: '#6b7280' }}>
                <th style={{ padding: '8px' }}>Executed At</th>
                <th style={{ padding: '8px' }}>Mode</th>
                <th style={{ padding: '8px' }}>Entity</th>
                <th style={{ padding: '8px' }}>Actions Run</th>
                <th style={{ padding: '8px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {history.slice(0, 20).map((entry, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '8px' }}>{entry.executedAt ? formatDate(entry.executedAt) : '—'}</td>
                  <td style={{ padding: '8px' }}>{entry.isTest ? 'Test Run' : 'Live'}</td>
                  <td style={{ padding: '8px' }}>{entry.entityType || 'Lead'}</td>
                  <td style={{ padding: '8px' }}>{entry.actionsExecuted ?? 0}</td>
                  <td style={{ padding: '8px', textTransform: 'capitalize', color: '#10b981', fontWeight: 600 }}>{entry.status || 'success'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default AutomationDetails;
