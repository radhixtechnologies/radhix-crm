import { useCallback, useEffect, useState } from 'react';
import { FiShield, FiSave, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import '../../styles/pro-suite.css';

export default function RolePermissionsPage() {
  const { isSuperAdmin } = useAuth();
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [actions, setActions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/role-permissions');
      const list = res.data?.data || [];
      setRoles(list);
      setModules(res.data?.modules || []);
      setActions(res.data?.actions || []);
      if (list.length && !selectedRoleId) {
        const firstEditable = list.find((r) => r.slug !== 'super_admin') || list[0];
        setSelectedRoleId(firstEditable._id);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load role permissions.');
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId]);

  useEffect(() => {
    load();
  }, [load]);

  const activeRole = roles.find((r) => r._id === selectedRoleId);

  const toggleModule = (mod) => {
    if (!isSuperAdmin || !activeRole || activeRole.slug === 'super_admin') return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r._id !== activeRole._id) return r;
        const has = (r.modules || []).includes(mod);
        return {
          ...r,
          modules: has ? r.modules.filter((m) => m !== mod) : [...(r.modules || []), mod],
        };
      })
    );
  };

  const toggleAction = (mod, act) => {
    if (!isSuperAdmin || !activeRole || activeRole.slug === 'super_admin') return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r._id !== activeRole._id) return r;
        const perms = { ...(r.permissions || {}) };
        const modPerms = { ...(perms[mod] || {}) };
        modPerms[act] = !modPerms[act];
        perms[mod] = modPerms;
        return { ...r, permissions: perms };
      })
    );
  };

  const handleSave = async () => {
    if (!activeRole) return;
    setSaving(true);
    try {
      const res = await api.put(`/role-permissions/${activeRole._id}`, {
        modules: activeRole.modules || [],
        permissions: activeRole.permissions || {},
      });
      toast.success(res.data?.message || 'Permissions saved!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save permissions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Role-Based Permissions Matrix</h1>
          <p className="pro-hero-sub">Control granular View, Create, Edit, Delete &amp; Export rights per role across every CRM module.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          {isSuperAdmin && activeRole && activeRole.slug !== 'super_admin' && (
            <button type="button" className="pro-btn pro-btn-primary" disabled={saving} onClick={handleSave}>
              <FiSave /> {saving ? 'Saving...' : 'Save Matrix'}
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading roles...</div>
      ) : (
        <>
          <div className="pro-tabs">
            {roles.map((r) => (
              <button
                key={r._id}
                type="button"
                className={`pro-tab ${selectedRoleId === r._id ? 'active' : ''}`}
                onClick={() => setSelectedRoleId(r._id)}
              >
                <FiShield style={{ marginRight: 6 }} />
                {r.name}
              </button>
            ))}
          </div>

          {activeRole && (
            <div className="pro-card">
              {activeRole.slug === 'super_admin' && (
                <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(79,70,229,0.1)', color: '#4f46e5', fontWeight: 600, fontSize: 13 }}>
                  Super Admin always retains unrestricted system-wide access.
                </div>
              )}
              {!isSuperAdmin && activeRole.slug !== 'super_admin' && (
                <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.12)', color: '#b45309', fontWeight: 600, fontSize: 13 }}>
                  Read-only preview — only Super Admin can modify role permissions.
                </div>
              )}

              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead>
                    <tr>
                      <th>Module</th>
                      <th style={{ textAlign: 'center' }}>Module Enabled</th>
                      {actions.map((act) => (
                        <th key={act} style={{ textAlign: 'center', textTransform: 'capitalize' }}>{act}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {modules.map((mod) => {
                      const isLocked = !isSuperAdmin || activeRole.slug === 'super_admin';
                      const enabled = activeRole.slug === 'super_admin' || (activeRole.modules || []).includes(mod);
                      return (
                        <tr key={mod}>
                          <td style={{ fontWeight: 700, textTransform: 'capitalize' }}>{mod.replace(/_/g, ' ')}</td>
                          <td style={{ textAlign: 'center' }}>
                            <input type="checkbox" checked={enabled} disabled={isLocked} onChange={() => toggleModule(mod)} />
                          </td>
                          {actions.map((act) => {
                            const checked = activeRole.slug === 'super_admin' || Boolean(activeRole.permissions?.[mod]?.[act]);
                            return (
                              <td key={act} style={{ textAlign: 'center' }}>
                                <input type="checkbox" checked={checked} disabled={isLocked} onChange={() => toggleAction(mod, act)} />
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
