import { useEffect, useState, useCallback } from 'react';
import {
  FiHeart,
  FiPlus,
  FiMonitor,
  FiPrinter,
  FiPlay,
  FiCheckCircle,
  FiX,
  FiRefreshCw,
} from 'react-icons/fi';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

export default function ClinicQueueHub() {
  const [tokens, setTokens] = useState([]);
  const [serving, setServing] = useState(null);
  const [summary, setSummary] = useState({ total: 0, waiting: 0, serving: 0, completed: 0, revenue: 0 });
  const [clinic, setClinic] = useState({ name: 'Radhix Clinic', phone: '', address: '' });
  const [tvMode, setTvMode] = useState(false);
  const [showIssue, setShowIssue] = useState(false);
  const [rxToken, setRxToken] = useState(null);
  const [printMode, setPrintMode] = useState(false);

  const [issueForm, setIssueForm] = useState({
    patientName: '',
    patientPhone: '',
    patientAge: '',
    patientGender: 'Male',
    doctorName: 'Dr. Sharma',
    department: 'OPD',
    feeAmount: 500,
    paymentStatus: 'paid',
  });

  const [rxForm, setRxForm] = useState({
    bp: '',
    pulse: '',
    temp: '',
    weight: '',
    chiefComplaint: '',
    diagnosis: '',
    advice: '',
    labTests: '',
    followUpDate: '',
    medicines: [{ name: '', dosage: '1-0-1', timing: 'After food', duration: '5 days' }],
  });

  const loadQueue = useCallback(async () => {
    try {
      const res = await proSuiteService.getClinicQueue();
      setTokens(res.data?.tokens || []);
      setServing(res.data?.serving || null);
      if (res.data?.summary) setSummary(res.data.summary);
      if (res.data?.clinic) setClinic(res.data.clinic);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load clinic queue');
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleIssue = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.issueClinicToken(issueForm);
      toast.success('OPD Token issued!');
      setShowIssue(false);
      setIssueForm((p) => ({ ...p, patientName: '', patientPhone: '', patientAge: '' }));
      loadQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not issue token');
    }
  };

  const setStatus = async (id, status) => {
    try {
      await proSuiteService.updateClinicTokenStatus(id, { status });
      loadQueue();
    } catch {
      toast.error('Status update failed');
    }
  };

  const openRx = (tok) => {
    setRxToken(tok);
    setPrintMode(false);
    setRxForm({
      bp: tok.vitals?.bp || '',
      pulse: tok.vitals?.pulse || '',
      temp: tok.vitals?.temp || '',
      weight: tok.vitals?.weight || '',
      chiefComplaint: tok.prescription?.chiefComplaint || '',
      diagnosis: tok.prescription?.diagnosis || '',
      advice: tok.prescription?.advice || '',
      labTests: (tok.prescription?.labTests || []).join(', '),
      followUpDate: tok.prescription?.followUpDate ? String(tok.prescription.followUpDate).slice(0, 10) : '',
      medicines: tok.prescription?.medicines?.length
        ? tok.prescription.medicines
        : [{ name: '', dosage: '1-0-1', timing: 'After food', duration: '5 days' }],
    });
  };

  const saveRx = async (e) => {
    e.preventDefault();
    if (!rxToken) return;
    try {
      const res = await proSuiteService.saveClinicPrescription(rxToken._id, {
        vitals: { bp: rxForm.bp, pulse: rxForm.pulse, temp: rxForm.temp, weight: rxForm.weight },
        chiefComplaint: rxForm.chiefComplaint,
        diagnosis: rxForm.diagnosis,
        advice: rxForm.advice,
        labTests: rxForm.labTests,
        followUpDate: rxForm.followUpDate || null,
        medicines: rxForm.medicines,
      });
      setRxToken(res.data?.token || rxToken);
      setPrintMode(true);
      toast.success('Digital Prescription saved!');
      loadQueue();
    } catch {
      toast.error('Could not save prescription');
    }
  };

  const waitingList = tokens.filter((t) => t.status === 'waiting');

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiHeart style={{ color: '#dc2626' }} /> Clinic OPD Queue &amp; Digital Rx</h1>
          <p className="pro-hero-sub">Live waiting room token board, TV Display mode &amp; printable Digital Prescription (Rx) pad.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadQueue}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setTvMode(true)}><FiMonitor /> TV Display</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowIssue(true)}><FiPlus /> Issue Token</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label">Now Serving</div>
          <div className="pro-kpi-val" style={{ color: '#dc2626' }}>{serving ? `#${serving.tokenNumber}` : '—'}</div>
          <div className="pro-kpi-sub">{serving?.patientName || 'Ready for next patient'}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Waiting</div>
          <div className="pro-kpi-val" style={{ color: '#d97706' }}>{summary.waiting}</div>
          <div className="pro-kpi-sub">In lobby queue</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Consulted</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>{summary.completed}</div>
          <div className="pro-kpi-sub">Total tokens: {summary.total}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">OPD Fee Collection</div>
          <div className="pro-kpi-val">₹{summary.revenue.toLocaleString('en-IN')}</div>
        </div>
      </div>

      <div className="pro-card">
        {tokens.length === 0 ? (
          <div className="pro-empty">No OPD tokens issued today. Click <strong>Issue Token</strong> to start the queue.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th>Patient</th>
                  <th>Doctor / Dept</th>
                  <th>Fee</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tokens.map((t) => (
                  <tr key={t._id}>
                    <td><strong style={{ fontSize: 16 }}>#{t.tokenNumber}</strong></td>
                    <td>
                      <strong>{t.patientName}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>
                        {[t.patientAge, t.patientGender, t.patientPhone].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td>{t.doctorName}<div style={{ fontSize: 11.5, color: '#64748b' }}>{t.department}</div></td>
                    <td>
                      ₹{t.feeAmount || 0} <span className={`pro-badge ${t.paymentStatus === 'paid' ? 'green' : 'amber'}`}>{t.paymentStatus}</span>
                    </td>
                    <td>
                      <span className={`pro-badge ${t.status === 'serving' ? 'red' : t.status === 'completed' ? 'green' : t.status === 'waiting' ? 'amber' : 'slate'}`}>
                        {t.status}
                      </span>
                    </td>
                    <td>
                      <div className="pro-actions" style={{ gap: 6 }}>
                        {t.status === 'waiting' && (
                          <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => setStatus(t._id, 'serving')}>
                            <FiPlay /> Call
                          </button>
                        )}
                        <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => openRx(t)}>
                          Rx Builder
                        </button>
                        {t.status === 'serving' && (
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setStatus(t._id, 'completed')}>
                            <FiCheckCircle /> Done
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {tvMode && (
        <div className="tv-display-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h1 style={{ margin: 0, fontSize: 32 }}>{clinic.name} — OPD Token Display</h1>
            <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setTvMode(false)}><FiX /> Exit TV Mode</button>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 22, opacity: 0.75, letterSpacing: '0.12em' }}>NOW SERVING</div>
            <div style={{ fontSize: 'clamp(72px, 14vw, 150px)', fontWeight: 900, color: '#34d399', lineHeight: 1.05 }}>
              {serving ? `#${serving.tokenNumber}` : '--'}
            </div>
            <div style={{ fontSize: 34, fontWeight: 700 }}>{serving?.patientName || 'Please Wait'}</div>
            <div style={{ fontSize: 20, opacity: 0.75, marginTop: 8 }}>{serving?.doctorName || ''}</div>
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
            {waitingList.slice(0, 6).map((w) => (
              <div key={w._id} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 16, padding: '14px 24px', textAlign: 'center' }}>
                <div style={{ fontSize: 28, fontWeight: 800 }}>#{w.tokenNumber}</div>
                <div style={{ fontSize: 14, opacity: 0.85 }}>{w.patientName}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {showIssue && (
        <div className="pro-modal-backdrop" onClick={() => setShowIssue(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Issue New OPD Token</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowIssue(false)}><FiX /></button>
            </div>
            <form onSubmit={handleIssue} className="pro-form-grid">
              <div className="pro-field">
                <label>Patient Name *</label>
                <input className="pro-input" required value={issueForm.patientName} onChange={(e) => setIssueForm((p) => ({ ...p, patientName: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Phone</label>
                <input className="pro-input" value={issueForm.patientPhone} onChange={(e) => setIssueForm((p) => ({ ...p, patientPhone: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Age</label>
                <input className="pro-input" value={issueForm.patientAge} onChange={(e) => setIssueForm((p) => ({ ...p, patientAge: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Doctor</label>
                <input className="pro-input" value={issueForm.doctorName} onChange={(e) => setIssueForm((p) => ({ ...p, doctorName: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Department</label>
                <input className="pro-input" value={issueForm.department} onChange={(e) => setIssueForm((p) => ({ ...p, department: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Consultation Fee (₹)</label>
                <input type="number" className="pro-input" value={issueForm.feeAmount} onChange={(e) => setIssueForm((p) => ({ ...p, feeAmount: e.target.value }))} />
              </div>
              <div className="pro-actions" style={{ gridColumn: '1 / -1', justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowIssue(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary">Issue Token</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rxToken && (
        <div className="pro-modal-backdrop" onClick={() => setRxToken(null)}>
          <div className="pro-modal" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Digital Prescription (Rx) — Token #{rxToken.tokenNumber}</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setRxToken(null)}><FiX /></button>
            </div>
            {printMode ? (
              <div>
                <div className="printable-area" style={{ padding: 20, border: '1px solid #cbd5e1', borderRadius: 12, background: '#fff', color: '#0f172a' }}>
                  <div style={{ borderBottom: '2px solid #0f172a', paddingBottom: 10, marginBottom: 14, display: 'flex', justifyContent: 'space-between' }}>
                    <div>
                      <h2 style={{ margin: 0 }}>{clinic.name}</h2>
                      <div style={{ fontSize: 12 }}>{clinic.address} {clinic.phone ? `· ${clinic.phone}` : ''}</div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <strong>{rxToken.doctorName}</strong>
                      <div style={{ fontSize: 12 }}>{rxToken.department}</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 12 }}>
                    <span><strong>Patient:</strong> {rxToken.patientName} ({[rxToken.patientAge, rxToken.patientGender].filter(Boolean).join(', ')})</span>
                    <span><strong>Date:</strong> {new Date().toLocaleDateString('en-IN')}</span>
                  </div>
                  {(rxForm.bp || rxForm.pulse || rxForm.temp || rxForm.weight) && (
                    <div style={{ fontSize: 12, background: '#f1f5f9', padding: '6px 10px', borderRadius: 6, marginBottom: 12 }}>
                      Vitals — BP: {rxForm.bp || '-'} | Pulse: {rxForm.pulse || '-'} | Temp: {rxForm.temp || '-'} | Wt: {rxForm.weight || '-'}
                    </div>
                  )}
                  {rxForm.diagnosis && <p style={{ fontSize: 13 }}><strong>Diagnosis:</strong> {rxForm.diagnosis}</p>}
                  <h4>℞ Medicines</h4>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #94a3b8' }}>
                        <th style={{ textAlign: 'left', padding: 6 }}>Medicine</th>
                        <th style={{ textAlign: 'left', padding: 6 }}>Dosage</th>
                        <th style={{ textAlign: 'left', padding: 6 }}>Timing</th>
                        <th style={{ textAlign: 'left', padding: 6 }}>Duration</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rxForm.medicines.filter((m) => m.name).map((m, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                          <td style={{ padding: 6 }}><strong>{m.name}</strong></td>
                          <td style={{ padding: 6 }}>{m.dosage}</td>
                          <td style={{ padding: 6 }}>{m.timing}</td>
                          <td style={{ padding: 6 }}>{m.duration}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {rxForm.labTests && <p style={{ fontSize: 13, marginTop: 12 }}><strong>Lab Tests:</strong> {rxForm.labTests}</p>}
                  {rxForm.advice && <p style={{ fontSize: 13 }}><strong>Advice:</strong> {rxForm.advice}</p>}
                  {rxForm.followUpDate && <p style={{ fontSize: 13 }}><strong>Next Follow-Up:</strong> {rxForm.followUpDate}</p>}
                </div>
                <div className="pro-actions" style={{ justifyContent: 'flex-end', marginTop: 14 }}>
                  <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setPrintMode(false)}>Edit Rx</button>
                  <button type="button" className="pro-btn pro-btn-primary" onClick={() => window.print()}><FiPrinter /> Print Prescription</button>
                </div>
              </div>
            ) : (
              <form onSubmit={saveRx} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="pro-form-grid">
                  <div className="pro-field"><label>BP</label><input className="pro-input" placeholder="120/80" value={rxForm.bp} onChange={(e) => setRxForm((p) => ({ ...p, bp: e.target.value }))} /></div>
                  <div className="pro-field"><label>Pulse</label><input className="pro-input" placeholder="72 bpm" value={rxForm.pulse} onChange={(e) => setRxForm((p) => ({ ...p, pulse: e.target.value }))} /></div>
                  <div className="pro-field"><label>Temp</label><input className="pro-input" placeholder="98.6 °F" value={rxForm.temp} onChange={(e) => setRxForm((p) => ({ ...p, temp: e.target.value }))} /></div>
                  <div className="pro-field"><label>Weight</label><input className="pro-input" placeholder="68 kg" value={rxForm.weight} onChange={(e) => setRxForm((p) => ({ ...p, weight: e.target.value }))} /></div>
                </div>
                <div className="pro-form-grid">
                  <div className="pro-field"><label>Chief Complaint</label><input className="pro-input" value={rxForm.chiefComplaint} onChange={(e) => setRxForm((p) => ({ ...p, chiefComplaint: e.target.value }))} /></div>
                  <div className="pro-field"><label>Diagnosis</label><input className="pro-input" value={rxForm.diagnosis} onChange={(e) => setRxForm((p) => ({ ...p, diagnosis: e.target.value }))} /></div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <strong style={{ fontSize: 13 }}>Medicines</strong>
                    <button
                      type="button"
                      className="pro-btn pro-btn-ghost pro-btn-sm"
                      onClick={() => setRxForm((p) => ({ ...p, medicines: [...p.medicines, { name: '', dosage: '1-0-1', timing: 'After food', duration: '5 days' }] }))}
                    >
                      <FiPlus /> Add Row
                    </button>
                  </div>
                  {rxForm.medicines.map((m, idx) => (
                    <div key={idx} className="pro-form-grid" style={{ marginBottom: 8 }}>
                      <input className="pro-input" placeholder="Medicine name" value={m.name} onChange={(e) => setRxForm((p) => ({ ...p, medicines: p.medicines.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)) }))} />
                      <input className="pro-input" placeholder="1-0-1" value={m.dosage} onChange={(e) => setRxForm((p) => ({ ...p, medicines: p.medicines.map((row, i) => (i === idx ? { ...row, dosage: e.target.value } : row)) }))} />
                      <input className="pro-input" placeholder="After food" value={m.timing} onChange={(e) => setRxForm((p) => ({ ...p, medicines: p.medicines.map((row, i) => (i === idx ? { ...row, timing: e.target.value } : row)) }))} />
                      <input className="pro-input" placeholder="5 days" value={m.duration} onChange={(e) => setRxForm((p) => ({ ...p, medicines: p.medicines.map((row, i) => (i === idx ? { ...row, duration: e.target.value } : row)) }))} />
                    </div>
                  ))}
                </div>
                <div className="pro-form-grid">
                  <div className="pro-field"><label>Lab Tests (comma-separated)</label><input className="pro-input" placeholder="CBC, Lipid Profile" value={rxForm.labTests} onChange={(e) => setRxForm((p) => ({ ...p, labTests: e.target.value }))} /></div>
                  <div className="pro-field"><label>Follow-up Date</label><input type="date" className="pro-input" value={rxForm.followUpDate} onChange={(e) => setRxForm((p) => ({ ...p, followUpDate: e.target.value }))} /></div>
                </div>
                <div className="pro-field"><label>Doctor Advice</label><textarea className="pro-textarea" rows={2} value={rxForm.advice} onChange={(e) => setRxForm((p) => ({ ...p, advice: e.target.value }))} /></div>
                <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setRxToken(null)}>Cancel</button>
                  <button type="submit" className="pro-btn pro-btn-primary">Save &amp; Preview Print Rx</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
