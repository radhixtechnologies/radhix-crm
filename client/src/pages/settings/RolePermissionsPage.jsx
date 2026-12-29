import { useCallback, useEffect, useMemo, useState } from 'react';
import { FiShield, FiSave, FiRefreshCw, FiUsers, FiRotateCcw, FiCheckSquare } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import '../../styles/pro-suite.css';

function cycleTriState(current) {
  if (current === undefined) return true;
  if (current === true) return false;
  return undefined;
}

function triLabel(val) {
  if (val === true) return 'Allow';
  if (val === false) return 'Deny';
  return 'Inherit';
}

function triStyle(val) {
  if (val === true) return { background: 'var(--success-light, #ecfdf5)', color: 'var(--success-dark, #047857)', borderColor: '#6ee7b7' };
  if (val === false) return { background: 'var(--error-light, #fef2f2)', color: 'var(--error-text, #b91c1c)', borderColor: '#fca5a5' };
  return { background: 'var(--bg-subtle, #f1f5f9)', color: 'var(--text-secondary, #475569)', borderColor: 'var(--border, #cbd5e1)' };
}

export default function RolePermissionsPage() {
  const { isSuperAdmin } = useAuth();
  const [tab, setTab] = useState('roles'); // 'roles' | 'users'
  const [roles, setRoles] = useState([]);
  const [modules, setModules] = useState([]);
  const [actions, setActions] = useState([]);
  const [subFunctions, setSubFunctions] = useState([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Employee-wise override state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState('');
  const [userOverrides, setUserOverrides] = useState({ permissions: {}, functions: {} });
  const [loadingUser, setLoadingUser] = useState(false);
  const [savingUser, setSavingUser] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [rolesRes, usersRes] = await Promise.all([
        api.get('/role-permissions'),
        api.get('/role-permissions/users'),
      ]);
      const list = rolesRes.data?.data || [];
      setRoles(list);
      setModules(rolesRes.data?.modules || []);
      setActions(rolesRes.data?.actions || []);
      setSubFunctions(rolesRes.data?.subFunctions || []);
      if (list.length && !selectedRoleId) {
        const firstEditable = list.find((r) => r.slug !== 'super_admin') || list[0];
        setSelectedRoleId(firstEditable._id);
      }
      const userList = usersRes.data?.data || [];
      setUsers(userList);
      if (userList.length && !selectedUserId) {
        const firstNonSuper = userList.find((u) => String(u.role || '').toLowerCase() !== 'super_admin') || userList[0];
        setSelectedUserId(firstNonSuper._id);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load role permissions.');
    } finally {
      setLoading(false);
    }
  }, [selectedRoleId, selectedUserId]);

  useEffect(() => {
    load();
  }, [load]);

  const loadSelectedUserOverrides = useCallback(async (uid) => {
    if (!uid) return;
    setLoadingUser(true);
    try {
      const res = await api.get(`/role-permissions/user/${uid}`);
      const ov = res.data?.data?.overrides || {};
      setUserOverrides({
        permissions: ov.permissions && typeof ov.permissions === 'object' ? { ...ov.permissions } : {},
        functions: ov.functions && typeof ov.functions === 'object' ? { ...ov.functions } : {},
      });
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load employee permissions.');
    } finally {
      setLoadingUser(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'users' && selectedUserId) {
      loadSelectedUserOverrides(selectedUserId);
    }
  }, [tab, selectedUserId, loadSelectedUserOverrides]);

  const activeRole = roles.find((r) => r._id === selectedRoleId);
  const activeUser = users.find((u) => u._id === selectedUserId);
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.role || '').toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const groupedFunctions = useMemo(() => {
    const map = {};
    subFunctions.forEach((fn) => {
      if (!map[fn.module]) map[fn.module] = [];
      map[fn.module].push(fn);
    });
    return map;
  }, [subFunctions]);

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
        const current = typeof modPerms[act] === 'boolean' ? modPerms[act] : true;
        modPerms[act] = !current;
        perms[mod] = modPerms;
        return { ...r, permissions: perms };
      })
    );
  };

  const toggleRoleFunction = (fnKey) => {
    if (!isSuperAdmin || !activeRole || activeRole.slug === 'super_admin') return;
    setRoles((prev) =>
      prev.map((r) => {
        if (r._id !== activeRole._id) return r;
        const perms = { ...(r.permissions || {}) };
        const fns = { ...(perms._functions || {}) };
        const current = typeof fns[fnKey] === 'boolean' ? fns[fnKey] : true;
        fns[fnKey] = !current;
        perms._functions = fns;
        return { ...r, permissions: perms };
      })
    );
  };

  const handleSaveRole = async () => {
    if (!activeRole) return;
    setSaving(true);
    try {
      const res = await api.put(`/role-permissions/${activeRole._id}`, {
        modules: activeRole.modules || [],
        permissions: activeRole.permissions || {},
      });
      toast.success(res.data?.message || 'Role permissions saved!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save role permissions.');
    } finally {
      setSaving(false);
    }
  };

  const toggleUserAction = (mod, act) => {
    if (!isSuperAdmin || !activeUser || String(activeUser.role).toLowerCase() === 'super_admin') return;
    setUserOverrides((prev) => {
      const nextPerms = { ...(prev.permissions || {}) };
      const modObj = { ...(nextPerms[mod] || {}) };
      const nextVal = cycleTriState(modObj[act]);
      if (nextVal === undefined) delete modObj[act];
      else modObj[act] = nextVal;
      nextPerms[mod] = modObj;
      return { ...prev, permissions: nextPerms };
    });
  };

  const toggleUserFn = (fnKey) => {
    if (!isSuperAdmin || !activeUser || String(activeUser.role).toLowerCase() === 'super_admin') return;
    setUserOverrides((prev) => {
      const nextFns = { ...(prev.functions || {}) };
      const nextVal = cycleTriState(nextFns[fnKey]);
      if (nextVal === undefined) delete nextFns[fnKey];
      else nextFns[fnKey] = nextVal;
      return { ...prev, functions: nextFns };
    });
  };

  const handleSaveUserOverrides = async () => {
    if (!activeUser) return;
    setSavingUser(true);
    try {
      const res = await api.put(`/role-permissions/user/${activeUser._id}`, userOverrides);
      toast.success(res.data?.message || 'Employee permissions saved!');
      setUsers((prev) =>
        prev.map((u) => (u._id === activeUser._id ? { ...u, permissionOverrides: res.data?.data?.permissionOverrides || userOverrides } : u))
      );
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save employee overrides.');
    } finally {
      setSavingUser(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Module &amp; Function Permissions</h1>
          <p className="pro-hero-sub">
            Enforced backend &amp; UI controls for View, Create, Edit, Delete, Export, sub-functions &amp; individual employee overrides.
          </p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          {tab === 'roles' && isSuperAdmin && activeRole && activeRole.slug !== 'super_admin' && (
            <button type="button" className="pro-btn pro-btn-primary" disabled={saving} onClick={handleSaveRole}>
              <FiSave /> {saving ? 'Saving...' : 'Save Role Matrix'}
            </button>
          )}
          {tab === 'users' && isSuperAdmin && activeUser && String(activeUser.role).toLowerCase() !== 'super_admin' && (
            <>
              <button
                type="button"
                className="pro-btn pro-btn-ghost"
                onClick={() => setUserOverrides({ permissions: {}, functions: {} })}
              >
                <FiRotateCcw /> Reset to Role
              </button>
              <button type="button" className="pro-btn pro-btn-primary" disabled={savingUser} onClick={handleSaveUserOverrides}>
                <FiSave /> {savingUser ? 'Saving...' : 'Save Employee Overrides'}
              </button>
            </>
          )}
        </div>
      </div>

      <div className="pro-tabs" style={{ marginBottom: 14 }}>
        <button type="button" className={`pro-tab ${tab === 'roles' ? 'active' : ''}`} onClick={() => setTab('roles')}>
          <FiShield style={{ marginRight: 6 }} /> Role Matrix (Global Defaults)
        </button>
        <button type="button" className={`pro-tab ${tab === 'users' ? 'active' : ''}`} onClick={() => setTab('users')}>
          <FiUsers style={{ marginRight: 6 }} /> Employee-Wise Overrides ({users.length})
        </button>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading permission matrix...</div>
      ) : tab === 'roles' ? (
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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="pro-card">
                {activeRole.slug === 'super_admin' && (
                  <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(79,70,229,0.1)', color: '#4f46e5', fontWeight: 600, fontSize: 13 }}>
                    Super Admin always retains unrestricted system-wide access.
                  </div>
                )}
                {!isSuperAdmin && activeRole.slug !== 'super_admin' && (
                  <div style={{ marginBottom: 12, padding: '10px 14px', borderRadius: 10, background: 'rgba(245,158,11,0.12)', color: '#b45309', fontWeight: 600, fontSize: 13 }}>
                    Read-only preview — only Super Admin can modify permissions.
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
                              const rawVal = activeRole.permissions?.[mod]?.[act];
                              const checked = activeRole.slug === 'super_admin' || (typeof rawVal === 'boolean' ? rawVal : true);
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

              <div className="pro-card">
                <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FiCheckSquare /> Granular Sub-Functions ({subFunctions.length})
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                  {Object.entries(groupedFunctions).map(([mod, list]) => {
                    const isLocked = !isSuperAdmin || activeRole.slug === 'super_admin';
                    return (
                      <div key={mod} style={{ padding: 12, borderRadius: 12, border: '1px solid var(--border, #e2e8f0)', background: 'var(--bg-subtle, #f8fafc)' }}>
                        <div style={{ fontWeight: 800, fontSize: 13, textTransform: 'uppercase', color: '#4338ca', marginBottom: 8 }}>
                          {mod.replace(/_/g, ' ')}
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                          {list.map((fn) => {
                            const rawVal = activeRole.permissions?._functions?.[fn.key];
                            const checked = activeRole.slug === 'super_admin' || (typeof rawVal === 'boolean' ? rawVal : true);
                            return (
                              <label key={fn.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: isLocked ? 'default' : 'pointer' }}>
                                <input type="checkbox" checked={checked} disabled={isLocked} onChange={() => toggleRoleFunction(fn.key)} />
                                <span>{fn.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="pro-grid-main-side">
          <div className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="pro-input"
              placeholder="Search employee name, email, role..."
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
            />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 540, overflowY: 'auto' }}>
              {filteredUsers.map((u) => {
                const selected = u._id === selectedUserId;
                const ovCount = Object.keys(u.permissionOverrides?.functions || {}).length +
                  Object.values(u.permissionOverrides?.permissions || {}).reduce((s, o) => s + Object.keys(o || {}).length, 0);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => setSelectedUserId(u._id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: `1px solid ${selected ? '#4f46e5' : 'var(--border, #e2e8f0)'}`,
                      background: selected ? '#eef2ff' : 'var(--surface, #ffffff)',
                      color: 'var(--text-primary, #0f172a)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13.5 }}>{u.name}</strong>
                      {ovCount > 0 && <span className="pro-badge pro-badge-primary">{ovCount} custom</span>}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b' }}>{u.email} · {String(u.role || '').replace(/_/g, ' ')}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pro-card">
            {!activeUser ? (
              <p style={{ color: '#64748b' }}>Select an employee to customize their permissions.</p>
            ) : String(activeUser.role).toLowerCase() === 'super_admin' ? (
              <p style={{ color: '#4f46e5', fontWeight: 600 }}>Super Admin always has unrestricted full access.</p>
            ) : loadingUser ? (
              <p style={{ color: '#64748b' }}>Loading overrides for {activeUser.name}...</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <h3 style={{ margin: 0 }}>{activeUser.name}</h3>
                  <p style={{ margin: '4px 0 0', fontSize: 12.5, color: '#64748b' }}>
                    Click any badge to cycle: <strong>Inherit</strong> (uses role rule) → <strong>Allow</strong> → <strong>Deny</strong>.
                  </p>
                </div>

                <div className="pro-table-wrap">
                  <table className="pro-table">
                    <thead>
                      <tr>
                        <th>Module</th>
                        {actions.map((act) => (
                          <th key={act} style={{ textAlign: 'center', textTransform: 'capitalize' }}>{act}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {modules.map((mod) => (
                        <tr key={mod}>
                          <td style={{ fontWeight: 700, textTransform: 'capitalize' }}>{mod.replace(/_/g, ' ')}</td>
                          {actions.map((act) => {
                            const val = userOverrides.permissions?.[mod]?.[act];
                            return (
                              <td key={act} style={{ textAlign: 'center' }}>
                                <button
                                  type="button"
                                  disabled={!isSuperAdmin}
                                  onClick={() => toggleUserAction(mod, act)}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: 999,
                                    border: '1px solid',
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                    cursor: isSuperAdmin ? 'pointer' : 'default',
                                    ...triStyle(val),
                                  }}
                                >
                                  {triLabel(val)}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div>
                  <h4 style={{ margin: '0 0 10px' }}>Specific Function Overrides</h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 8 }}>
                    {subFunctions.map((fn) => {
                      const val = userOverrides.functions?.[fn.key];
                      return (
                        <div
                          key={fn.key}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                            padding: '8px 10px',
                            borderRadius: 10,
                            border: '1px solid var(--border, #e2e8f0)',
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 600 }}>{fn.label}</div>
                            <div style={{ fontSize: 11, color: '#64748b', textTransform: 'uppercase' }}>{fn.module}</div>
                          </div>
                          <button
                            type="button"
                            disabled={!isSuperAdmin}
                            onClick={() => toggleUserFn(fn.key)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: 999,
                              border: '1px solid',
                              fontSize: 11,
                              fontWeight: 700,
                              cursor: isSuperAdmin ? 'pointer' : 'default',
                              flexShrink: 0,
                              ...triStyle(val),
                            }}
                          >
                            {triLabel(val)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
