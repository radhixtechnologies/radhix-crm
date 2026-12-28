import { useCallback, useEffect, useState } from 'react';
import { FiTool, FiPlus, FiRefreshCw, FiKey, FiCheckCircle, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function ServiceJobsPage() {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [otpInputs, setOtpInputs] = useState({});
  const [form, setForm] = useState({ customerName: '', customerPhone: '', address: '', serviceType: 'AMC Visit', technicianName: '', scheduledDate: new Date().toISOString().slice(0, 10), checklist: 'Inspect equipment\nClean filters\nTest final operation' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations/service-jobs');
      setJobs(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load service jobs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/operations/service-jobs', form);
      toast.success(res.data?.message || 'Service job created!');
      setOpen(false);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to dispatch job.');
    }
  };

  const toggleItem = async (jobId, index) => {
    try {
      await api.patch(`/operations/service-jobs/${jobId}/checklist`, { index });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update checklist.');
    }
  };

  const genOtp = async (jobId) => {
    try {
      const res = await api.post(`/operations/service-jobs/${jobId}/otp/generate`);
      toast.success(res.data?.message || 'OTP generated!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'OTP generation failed.');
    }
  };

  const verifyOtp = async (jobId) => {
    const otp = otpInputs[jobId] || '';
    try {
      const res = await api.post(`/operations/service-jobs/${jobId}/otp/verify`, { otp });
      toast.success(res.data?.message || 'Job signed off!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Invalid OTP.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiTool /> Field Service &amp; AMC Job Dispatch</h1>
          <p className="pro-hero-sub">Assign technicians, track checklists &amp; close jobs with 4-digit customer OTP sign-off.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> Dispatch Job</button>
        </div>
      </div>

      {loading ? <div className="pro-card pro-empty">Loading service jobs...</div> : jobs.length === 0 ? (
        <div className="pro-card pro-empty">No AMC or field service jobs dispatched yet.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {jobs.map((job) => (
            <div key={job._id} className="pro-card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <strong>{job.jobNumber}</strong>
                    <span className={`pro-badge ${job.status === 'completed' ? 'green' : job.status === 'in_progress' ? 'amber' : 'indigo'}`}>{job.status.replace('_', ' ')}</span>
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 4 }}>{job.customerName}</div>
                  <div style={{ fontSize: 12, opacity: 0.72 }}>{job.serviceType} · Tech: {job.technicianName || 'Unassigned'} · {formatDate(job.scheduledDate)}</div>
                  {job.address && <div style={{ fontSize: 12, opacity: 0.7 }}>{job.address}</div>}
                </div>
                <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete job ${job.jobNumber}?`)) return; try { await api.delete(`/operations/service-jobs/${job._id}`); toast.success(`Deleted ${job.jobNumber}`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}><FiTrash2 /></button>
              </div>

              {(job.checklist || []).length > 0 && (
                <div style={{ display: 'grid', gap: 6, padding: '8px 0', borderTop: '1px solid rgba(148,163,184,0.2)' }}>
                  {job.checklist.map((item, idx) => (
                    <label key={idx} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
                      <input type="checkbox" checked={Boolean(item.done)} onChange={() => toggleItem(job._id, idx)} />
                      <span style={{ textDecoration: item.done ? 'line-through' : 'none', opacity: item.done ? 0.65 : 1 }}>{item.label}</span>
                    </label>
                  ))}
                </div>
              )}

              {job.status === 'completed' ? (
                <div style={{ color: '#059669', fontSize: 12.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FiCheckCircle /> Verified via Customer OTP {job.otpVerifiedAt ? `on ${formatDate(job.otpVerifiedAt)}` : ''}
                </div>
              ) : (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => genOtp(job._id)}><FiKey /> Send OTP</button>
                  <input className="pro-input" style={{ width: 100 }} placeholder="Enter OTP" value={otpInputs[job._id] || ''} onChange={(e) => setOtpInputs((p) => ({ ...p, [job._id]: e.target.value }))} />
                  <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => verifyOtp(job._id)}>Verify &amp; Close</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="pro-modal-backdrop" onClick={() => setOpen(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="pro-modal-head"><h3>Dispatch Field Service Job</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button></div>
            <div className="pro-form-grid">
              <label className="pro-field">Customer Name *<input className="pro-input" required value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} /></label>
              <label className="pro-field">Phone<input className="pro-input" value={form.customerPhone} onChange={(e) => setForm({ ...form, customerPhone: e.target.value })} /></label>
              <label className="pro-field">Service Type<input className="pro-input" value={form.serviceType} onChange={(e) => setForm({ ...form, serviceType: e.target.value })} /></label>
              <label className="pro-field">Technician Name<input className="pro-input" value={form.technicianName} onChange={(e) => setForm({ ...form, technicianName: e.target.value })} /></label>
              <label className="pro-field">Scheduled Date<input className="pro-input" type="date" value={form.scheduledDate} onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })} /></label>
              <label className="pro-field">Address<input className="pro-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
              <label className="pro-field" style={{ gridColumn: '1 / -1' }}>Checklist (one step per line)<textarea className="pro-textarea" rows={3} value={form.checklist} onChange={(e) => setForm({ ...form, checklist: e.target.value })} /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Create Job</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
