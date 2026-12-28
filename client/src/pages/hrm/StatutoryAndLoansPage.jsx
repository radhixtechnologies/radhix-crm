import { useCallback, useEffect, useState } from 'react';
import { FiCheck, FiClock, FiDollarSign, FiDownload, FiPlus, FiRefreshCw, FiShield, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export default function StatutoryAndLoansPage() {
  const now = new Date();
  const [tab, setTab] = useState('statutory');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [data, setData] = useState({ summary: {}, statutoryRows: [], loans: [], shifts: [], employees: [] });
  const [loading, setLoading] = useState(true);

  const [loanForm, setLoanForm] = useState({ employeeName: '', loanType: 'salary_advance', principalAmount: '', monthlyEmi: '', notes: '' });
  const [shiftForm, setShiftForm] = useState({ name: '', code: '', startTime: '09:30', endTime: '18:30', graceMinutes: 15, halfDayHours: 4.5, weekOffDays: 'Sunday', overtimeMultiplier: 1.5 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/hrm/statutory-loans/overview', { params: { month, year } });
      if (res.data?.data) setData(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load HRM statutory hub.');
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => { load(); }, [load]);

  const exportEcr = async () => {
    try {
      const res = await api.get('/hrm/statutory-loans/statutory/export/pf-ecr', { params: { month, year }, responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `PF_ESI_ECR_${year}-${String(month).padStart(2, '0')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('PF / ESI / PT ECR CSV exported!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Export failed.');
    }
  };

  const addLoan = async (e) => {
    e.preventDefault();
    try {
      await api.post('/hrm/statutory-loans/loans', loanForm);
      toast.success('Employee loan / advance saved!');
      setLoanForm({ employeeName: '', loanType: 'salary_advance', principalAmount: '', monthlyEmi: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const deductEmi = async (loan) => {
    if (!window.confirm(`Deduct EMI ${inr(loan.monthlyEmi)} from ${loan.employeeName}?`)) return;
    try {
      const res = await api.post(`/hrm/statutory-loans/loans/${loan._id}/deduct-emi`);
      toast.success(res.data?.message || 'EMI deducted!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'EMI deduction failed.');
    }
  };

  const addShift = async (e) => {
    e.preventDefault();
    try {
      await api.post('/hrm/statutory-loans/shifts', shiftForm);
      toast.success('Shift roster created!');
      setShiftForm({ name: '', code: '', startTime: '09:30', endTime: '18:30', graceMinutes: 15, halfDayHours: 4.5, weekOffDays: 'Sunday', overtimeMultiplier: 1.5 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const removeItem = async (url, label) => {
    if (!window.confirm(`Delete "${label}"?`)) return;
    try {
      await api.delete(url);
      toast.success(`Deleted "${label}".`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiShield style={{ color: '#4f46e5' }} /> PF / ESI Statutory, Loans &amp; Shifts</h1>
          <p className="pro-hero-sub">Indian payroll compliance ECR export, employee salary advances with EMI tracker &amp; shift rosters.</p>
        </div>
        <div className="pro-actions">
          <select className="pro-select" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>Month {m}</option>)}
          </select>
          <input type="number" className="pro-input" style={{ width: 92 }} value={year} onChange={(e) => setYear(Number(e.target.value))} />
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /></button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={exportEcr}><FiDownload /> PF/ESI CSV</button>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'statutory' ? 'active' : ''}`} onClick={() => setTab('statutory')}><FiShield /> PF / ESI / PT</button>
        <button type="button" className={`pro-tab ${tab === 'loans' ? 'active' : ''}`} onClick={() => setTab('loans')}><FiDollarSign /> Loans &amp; Advances ({data.loans.length})</button>
        <button type="button" className={`pro-tab ${tab === 'shifts' ? 'active' : ''}`} onClick={() => setTab('shifts')}><FiClock /> Shift Rosters ({data.shifts.length})</button>
      </div>

      {tab === 'statutory' && (
        <>
          <div className="pro-kpi-grid">
            <div className="pro-kpi"><div className="pro-kpi-label">Payroll Headcount</div><div className="pro-kpi-val">{data.summary.headcount || 0}</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">Total PF (Emp + Er)</div><div className="pro-kpi-val" style={{ color: '#4f46e5' }}>{inr(data.summary.totalPf)}</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">Total ESI (Emp + Er)</div><div className="pro-kpi-val" style={{ color: '#059669' }}>{inr(data.summary.totalEsi)}</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">Professional Tax</div><div className="pro-kpi-val" style={{ color: '#d97706' }}>{inr(data.summary.totalPt)}</div></div>
          </div>
          <div className="pro-card">
            {loading ? <div className="pro-empty">Calculating statutory figures...</div> : !data.statutoryRows.length ? (
              <div className="pro-empty">No payroll generated for {month}/{year} yet. Generate payroll to compute PF/ESI/PT automatically.</div>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Employee</th><th>Gross</th><th>PF Wage</th><th>Emp PF</th><th>Er PF</th><th>ESI (Emp/Er)</th><th>PT</th></tr></thead>
                  <tbody>
                    {data.statutoryRows.map((r) => (
                      <tr key={r._id}>
                        <td><strong>{r.employeeName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{r.employeeCode}</div></td>
                        <td>{inr(r.grossSalary)}</td>
                        <td>{inr(r.pfWage)}</td>
                        <td>{inr(r.employeePf)}</td>
                        <td>{inr(r.employerPf)}</td>
                        <td>{r.esiEligible ? `${inr(r.employeeEsi)} / ${inr(r.employerEsi)}` : 'N/A'}</td>
                        <td>{inr(r.professionalTax)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'loans' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!data.loans.length ? <div className="pro-empty">No employee loans or advances recorded.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Employee</th><th>Type</th><th>Principal</th><th>Balance</th><th>EMI / Paid</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {data.loans.map((l) => (
                      <tr key={l._id}>
                        <td><strong>{l.employeeName}</strong></td>
                        <td><span className="pro-badge slate">{l.loanType.replace('_', ' ')}</span></td>
                        <td>{inr(l.principalAmount)}</td>
                        <td><strong style={{ color: l.remainingBalance > 0 ? '#dc2626' : '#059669' }}>{inr(l.remainingBalance)}</strong></td>
                        <td>{inr(l.monthlyEmi)} · {l.paidEmis}/{l.totalEmis}</td>
                        <td><span className={`pro-badge ${l.status === 'closed' ? 'green' : 'amber'}`}>{l.status}</span></td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {l.status === 'active' && <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => deductEmi(l)}><FiCheck /> EMI</button>}
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeItem(`/hrm/statutory-loans/loans/${l._id}`, l.employeeName)}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addLoan} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Record Loan / Salary Advance</h3>
            <input className="pro-input" required placeholder="Employee Name *" value={loanForm.employeeName} onChange={(e) => setLoanForm({ ...loanForm, employeeName: e.target.value })} />
            <select className="pro-select" value={loanForm.loanType} onChange={(e) => setLoanForm({ ...loanForm, loanType: e.target.value })}>
              <option value="salary_advance">Salary Advance</option>
              <option value="personal_loan">Employee Loan</option>
              <option value="travel_advance">Travel Advance</option>
              <option value="equipment">Equipment Advance</option>
            </select>
            <div className="pro-form-grid">
              <input type="number" className="pro-input" required min="1" placeholder="Principal ₹ *" value={loanForm.principalAmount} onChange={(e) => setLoanForm({ ...loanForm, principalAmount: e.target.value })} />
              <input type="number" className="pro-input" required min="1" placeholder="Monthly EMI ₹ *" value={loanForm.monthlyEmi} onChange={(e) => setLoanForm({ ...loanForm, monthlyEmi: e.target.value })} />
            </div>
            <textarea className="pro-textarea" rows={2} placeholder="Notes" value={loanForm.notes} onChange={(e) => setLoanForm({ ...loanForm, notes: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Save Loan / Advance</button>
          </form>
        </div>
      )}

      {tab === 'shifts' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!data.shifts.length ? <div className="pro-empty">No shift rosters configured yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Shift</th><th>Hours</th><th>Grace / Half-Day</th><th>Week-Off</th><th>OT Mult.</th><th /></tr></thead>
                  <tbody>
                    {data.shifts.map((s) => (
                      <tr key={s._id}>
                        <td><strong>{s.name}</strong> <code style={{ marginLeft: 6 }}>{s.code}</code></td>
                        <td>{s.startTime} – {s.endTime}</td>
                        <td>{s.graceMinutes}m grace · {s.halfDayHours}h half</td>
                        <td>{(s.weekOffDays || []).join(', ')}</td>
                        <td>{s.overtimeMultiplier}×</td>
                        <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeItem(`/hrm/statutory-loans/shifts/${s._id}`, s.name)}><FiTrash2 /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addShift} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Shift Roster</h3>
            <div className="pro-form-grid">
              <input className="pro-input" required placeholder="Shift Name (e.g. Morning) *" value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} />
              <input className="pro-input" required placeholder="Code (e.g. GEN) *" value={shiftForm.code} onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value })} />
            </div>
            <div className="pro-form-grid">
              <input type="time" className="pro-input" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} />
              <input type="time" className="pro-input" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} />
            </div>
            <div className="pro-form-grid">
              <div className="pro-field"><label>Grace (mins)</label><input type="number" className="pro-input" value={shiftForm.graceMinutes} onChange={(e) => setShiftForm({ ...shiftForm, graceMinutes: e.target.value })} /></div>
              <div className="pro-field"><label>OT Multiplier</label><input type="number" step="0.25" className="pro-input" value={shiftForm.overtimeMultiplier} onChange={(e) => setShiftForm({ ...shiftForm, overtimeMultiplier: e.target.value })} /></div>
            </div>
            <input className="pro-input" placeholder="Week-off days (comma separated)" value={shiftForm.weekOffDays} onChange={(e) => setShiftForm({ ...shiftForm, weekOffDays: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Create Shift Roster</button>
          </form>
        </div>
      )}
    </div>
  );
}
