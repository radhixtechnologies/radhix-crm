import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiCheckCircle, FiCircle, FiArrowRight, FiRefreshCw, FiZap, FiDatabase, FiTrash2 } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import { launchService } from '../../services/launchService';
import { toast } from '../../utils/toast';
import Loader from '../../components/common/Loader';
import '../../styles/employee/timesheets.css';

const SetupWizard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState({ steps: [], completed: 0, total: 5, percent: 0 });
  const [demoStatus, setDemoStatus] = useState({ hasDemoData: false, count: 0 });
  const [demoBusy, setDemoBusy] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const [res, demoRes] = await Promise.allSettled([
        enterpriseService.getSetupStatus(),
        launchService.getDemoDataStatus(),
      ]);
      if (res.status === 'fulfilled' && res.value.data?.success) setStatus(res.value.data.data);
      if (demoRes.status === 'fulfilled' && demoRes.value.data?.success) {
        setDemoStatus({ hasDemoData: Boolean(demoRes.value.data.hasDemoData), count: demoRes.value.data.count || 0 });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSeedDemo = async () => {
    try {
      setDemoBusy(true);
      const res = await launchService.seedDemoData();
      toast.success(res.data?.message || 'Demo data loaded!');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load sample data.');
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    if (!window.confirm('Remove all sample demo records? Your real records will NOT be touched.')) return;
    try {
      setDemoBusy(true);
      const res = await launchService.clearDemoData();
      toast.success(res.data?.message || 'Sample data removed!');
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to clear sample data.');
    } finally {
      setDemoBusy(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <Loader />;

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title"><FiZap style={{ color: '#f59e0b', verticalAlign: 'middle' }} /> Workspace Setup Wizard</h1>
          <p className="page-subtitle">Complete these steps to launch your CRM professionally for your entire team</p>
        </div>
        <button className="btn btn-outline" onClick={load}><FiRefreshCw /> Re-check Status</button>
      </div>

      <div style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 60%, #4f46e5 100%)', color: '#fff', borderRadius: '20px', padding: '24px 28px', marginBottom: '22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '12px' }}>
          <div>
            <strong style={{ fontSize: '20px' }}>{status.completed} of {status.total} Setup Steps Completed</strong>
            <div style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '2px' }}>
              {status.percent === 100 ? 'Your workspace is 100% configured and ready for action!' : 'Finish the remaining steps below to unlock full CRM automation.'}
            </div>
          </div>
          <span style={{ fontSize: '30px', fontWeight: 900 }}>{status.percent}%</span>
        </div>
        <div style={{ height: '10px', borderRadius: '999px', background: 'rgba(255,255,255,0.2)', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${status.percent}%`, background: 'linear-gradient(90deg, #34d399, #60a5fa)', borderRadius: '999px', transition: 'width 0.4s ease' }} />
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {status.steps.map((step, idx) => (
          <div
            key={step.id}
            style={{
              background: 'var(--bg-surface, #fff)',
              border: step.done ? '1.5px solid #86efac' : '1px solid var(--border-color, #e2e8f0)',
              borderRadius: '16px',
              padding: '18px 22px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              flexWrap: 'wrap',
              transition: 'transform 0.16s ease, box-shadow 0.16s ease',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px' }}>
              {step.done ? (
                <FiCheckCircle size={24} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
              ) : (
                <FiCircle size={24} color="#94a3b8" style={{ flexShrink: 0, marginTop: '2px' }} />
              )}
              <div>
                <strong style={{ display: 'block', fontSize: '15.5px', color: 'var(--text-main)' }}>
                  {idx + 1}. {step.title}
                </strong>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>{step.description}</span>
              </div>
            </div>
            <button type="button" className={step.done ? 'btn btn-outline btn-sm' : 'btn btn-primary btn-sm'} onClick={() => navigate(step.path)}>
              {step.done ? 'Review' : step.cta} <FiArrowRight />
            </button>
          </div>
        ))}
      </div>

      <div
        style={{
          marginTop: '20px',
          background: 'var(--bg-surface, #fff)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '16px',
          padding: '20px 22px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
        }}
      >
        <div>
          <strong style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '15.5px' }}>
            <FiDatabase color="#4f46e5" /> Sample Demo Data ({demoStatus.hasDemoData ? `${demoStatus.count} demo leads active` : 'Empty workspace helper'})
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Explore Leads, Deals, Follow-ups, Invoices &amp; Field Visits instantly — then wipe ONLY demo records in 1 click before going live.
          </span>
        </div>
        {demoStatus.hasDemoData ? (
          <button type="button" className="btn" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }} disabled={demoBusy} onClick={handleClearDemo}>
            <FiTrash2 /> {demoBusy ? 'Clearing...' : 'Clear Sample Data'}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" disabled={demoBusy} onClick={handleSeedDemo}>
            <FiDatabase /> {demoBusy ? 'Loading...' : 'Load Sample Demo Data'}
          </button>
        )}
      </div>
    </div>
  );
};

export default SetupWizard;
