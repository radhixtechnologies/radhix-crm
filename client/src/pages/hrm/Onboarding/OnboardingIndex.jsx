import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiUserPlus, FiCheckSquare, FiList, FiLayout, FiSearch } from 'react-icons/fi';
import { employeeService } from '../../../services/employeeService';
import { formatDate } from '../../../utils/format';
import { toast } from '../../../utils/toast';
import HrmWorkflowStepper from '../../../components/hrm/HrmWorkflowStepper';
import '../../../styles/pro-suite.css';

export default function OnboardingIndex() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeeService.getEmployees({ limit: 200 });
      setEmployees(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load employees for onboarding.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = employees.filter((e) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const name = e.user?.name || `${e.firstName || ''} ${e.lastName || ''}`.trim() || '';
    return `${name} ${e.employeeId || ''} ${e.department || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="pro-page">
      <HrmWorkflowStepper active="onboarding" />
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Employee Onboarding Hub</h1>
          <p className="pro-hero-sub">Launch checklists, track joining tasks, and open onboarding dashboards for every hire.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => navigate('/employees/add')}>
            <FiUserPlus /> Add New Hire
          </button>
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <FiSearch style={{ color: '#64748b' }} />
        <input className="pro-input" placeholder="Search employee name, ID, department..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading team members...</div>
        ) : filtered.length === 0 ? (
          <div className="pro-empty">No employees found. Add a hire to start onboarding.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Joined</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Onboarding Views</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((emp) => {
                  const name = emp.user?.name || `${emp.firstName || ''} ${emp.lastName || ''}`.trim() || emp.employeeId;
                  return (
                    <tr key={emp._id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{name}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{emp.designation || 'Employee'} · {emp.employeeId}</div>
                      </td>
                      <td>{emp.department || '-'}</td>
                      <td>{formatDate(emp.joiningDate || emp.createdAt)}</td>
                      <td><span className="pro-badge indigo" style={{ textTransform: 'capitalize' }}>{emp.status || 'active'}</span></td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => navigate(`/hrm/onboarding/${emp._id}/dashboard`)}>
                            <FiLayout /> Overview
                          </button>
                          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => navigate(`/hrm/onboarding/${emp._id}/checklist`)}>
                            <FiCheckSquare /> Checklist
                          </button>
                          <button type="button" className="pro-btn pro-btn-primary" onClick={() => navigate(`/hrm/onboarding/${emp._id}/tasks`)}>
                            <FiList /> Tasks
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
