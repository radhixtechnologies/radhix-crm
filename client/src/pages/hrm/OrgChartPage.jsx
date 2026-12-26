import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiUsers, FiSearch, FiChevronDown, FiChevronRight, FiExternalLink, FiRefreshCw } from 'react-icons/fi';
import { employeeService } from '../../services/employeeService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const getEmpName = (emp) => emp?.user?.name || `${emp?.firstName || ''} ${emp?.lastName || ''}`.trim() || emp?.employeeId || 'Team Member';

function OrgNode({ node, childrenMap, expanded, toggle, onOpen }) {
  const kids = childrenMap.get(String(node._id)) || [];
  const isOpen = expanded.has(String(node._id));
  const initials = getEmpName(node).split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  return (
    <div style={{ marginLeft: 12, marginTop: 10 }}>
      <div
        className="pro-card"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '12px 16px',
          borderLeft: '3px solid #4f46e5',
          cursor: 'pointer',
        }}
        onClick={() => onOpen(node._id)}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          {kids.length > 0 ? (
            <button
              type="button"
              className="pro-btn pro-btn-ghost"
              style={{ padding: 6 }}
              onClick={(e) => {
                e.stopPropagation();
                toggle(String(node._id));
              }}
              aria-label={isOpen ? 'Collapse team' : 'Expand team'}
            >
              {isOpen ? <FiChevronDown /> : <FiChevronRight />}
            </button>
          ) : (
            <span style={{ width: 28 }} />
          )}
          <div style={{ width: 38, height: 38, borderRadius: 12, background: 'linear-gradient(135deg,#4f46e5,#06b6d4)', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, flexShrink: 0 }}>
            {initials || 'EM'}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{getEmpName(node)}</div>
            <div style={{ fontSize: 12, color: '#64748b' }}>
              {node.designation || 'Employee'} · {node.department || 'General'} {node.employeeId ? `· ${node.employeeId}` : ''}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          {kids.length > 0 && <span className="pro-badge indigo">{kids.length} report{kids.length === 1 ? '' : 's'}</span>}
          <FiExternalLink style={{ color: '#64748b' }} />
        </div>
      </div>

      {isOpen && kids.length > 0 && (
        <div style={{ marginLeft: 26, borderLeft: '2px dashed rgba(99,102,241,0.3)', paddingLeft: 10 }}>
          {kids.map((child) => (
            <OrgNode key={child._id} node={child} childrenMap={childrenMap} expanded={expanded} toggle={toggle} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrgChartPage() {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [expanded, setExpanded] = useState(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeeService.getEmployees({ limit: 500 });
      const list = res.data?.data || [];
      setEmployees(list);
      setExpanded(new Set(list.map((e) => String(e._id))));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load organization chart.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const departments = useMemo(
    () => Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).sort(),
    [employees]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (deptFilter !== 'all' && emp.department !== deptFilter) return false;
      if (!q) return true;
      return `${getEmpName(emp)} ${emp.designation || ''} ${emp.department || ''} ${emp.employeeId || ''}`.toLowerCase().includes(q);
    });
  }, [employees, deptFilter, search]);

  const { roots, childrenMap } = useMemo(() => {
    const mapById = new Set(filtered.map((e) => String(e._id)));
    const kids = new Map();
    const top = [];
    for (const emp of filtered) {
      const mgrId = emp.manager?._id || emp.manager;
      if (mgrId && mapById.has(String(mgrId)) && String(mgrId) !== String(emp._id)) {
        if (!kids.has(String(mgrId))) kids.set(String(mgrId), []);
        kids.get(String(mgrId)).push(emp);
      } else {
        top.push(emp);
      }
    }
    return { roots: top, childrenMap: kids };
  }, [filtered]);

  const toggle = (id) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Company Org Chart</h1>
          <p className="pro-hero-sub">Interactive reporting hierarchy across departments — click any card to open employee profile.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setExpanded(new Set(employees.map((e) => String(e._id))))}>
            Expand All
          </button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setExpanded(new Set())}>
            Collapse All
          </button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={load}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiUsers /> Total Team</div>
          <div className="pro-kpi-val">{employees.length}</div>
          <div className="pro-kpi-sub">{departments.length} departments</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Top-Level Leaders</div>
          <div className="pro-kpi-val">{roots.length}</div>
          <div className="pro-kpi-sub">Root reporting nodes</div>
        </div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ flex: '1 1 240px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <FiSearch style={{ color: '#64748b' }} />
          <input className="pro-input" placeholder="Search name, title, ID..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        </div>
        <select className="pro-input" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} style={{ minWidth: 180 }}>
          <option value="all">All Departments</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Building organization tree...</div>
      ) : roots.length === 0 ? (
        <div className="pro-card pro-empty">No employees found matching your filter.</div>
      ) : (
        <div>
          {roots.map((root) => (
            <OrgNode
              key={root._id}
              node={root}
              childrenMap={childrenMap}
              expanded={expanded}
              toggle={toggle}
              onOpen={(empId) => navigate(`/employees/${empId}`)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
