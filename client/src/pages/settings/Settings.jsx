import { useState, useEffect } from 'react';
import { userService } from '../../services/userService';
import { useAuth } from '../../context/AuthContext';
import { FiPlus, FiSearch, FiUsers, FiCheckCircle, FiDollarSign, FiBriefcase, FiKey, FiRefreshCw } from 'react-icons/fi';
import Modal from '../../components/common/Modal';
import Loader from '../../components/common/Loader';
import AdminTable from '../../components/Settings/AdminTable';
import ResetUserPasswordModal, { createStrongPassword } from '../../components/common/ResetUserPasswordModal';
import { ADMIN_MODULES } from '../../constants/adminModules';
import '../../styles/employee/employees.css'; // Uses employee styles for consistency
import '../../styles/forms.css';

const getModuleAccess = (modulesAccess = {}) => Object.fromEntries(
    ADMIN_MODULES.map(({ key }) => [key, modulesAccess[key] === true])
);

const Settings = () => {
    const { isSuperAdmin } = useAuth();
    const [activeTab, setActiveTab] = useState('admins'); // 'admins' | 'all-users'
    const [admins, setAdmins] = useState([]);
    const [allUsers, setAllUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [usersLoading, setUsersLoading] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [editingAdmin, setEditingAdmin] = useState(null);
    const [passwordTargetUser, setPasswordTargetUser] = useState(null);

    // Search State
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const [createForm, setCreateForm] = useState({
        name: '',
        email: '',
        password: '',
        modulesAccess: getModuleAccess(),
    });
    const [editForm, setEditForm] = useState({
        name: '',
        email: '',
        password: '',
        modulesAccess: getModuleAccess(),
    });

    // Debounce Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        fetchAdmins();
        if (isSuperAdmin) {
            fetchAllUsers();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [debouncedSearch, isSuperAdmin]);

    const fetchAdmins = async () => {
        try {
            setLoading(true);
            setLoadError('');
            const params = { role: 'admin' };
            if (debouncedSearch) {
                params.search = debouncedSearch;
            }
            const response = await userService.getUsers(params);
            if (response.data.success) {
                const users = Array.isArray(response.data.data) ? response.data.data : [];
                setAdmins(users.filter((admin) => admin.role === 'admin' || admin.role?.slug === 'admin'));
            }
        } catch (error) {
            console.error('Error fetching admins:', error);
            setLoadError(error.response?.data?.message || 'Unable to load admin settings.');
        } finally {
            setLoading(false);
        }
    };

    const fetchAllUsers = async () => {
        try {
            setUsersLoading(true);
            const params = {};
            if (debouncedSearch) {
                params.search = debouncedSearch;
            }
            const response = await userService.getUsers(params);
            if (response.data?.success) {
                setAllUsers(Array.isArray(response.data.data) ? response.data.data : []);
            }
        } catch (error) {
            console.error('Error fetching all users:', error);
        } finally {
            setUsersLoading(false);
        }
    };

    const handleModuleToggle = async (adminId, module, currentValue) => {
        try {
            const admin = admins.find((a) => a._id === adminId);
            const updatedModules = {
                ...admin.modulesAccess,
                [module]: !currentValue,
            };
            await userService.updateAdminModules(adminId, { modulesAccess: updatedModules });
            // Optimistic update
            setAdmins(prev => prev.map(a =>
                a._id === adminId ? { ...a, modulesAccess: updatedModules } : a
            ));
        } catch (error) {
            alert(error.response?.data?.message || 'Error updating module access');
            fetchAdmins(); // Revert on error
        }
    };

    const handleCreateAdmin = async (e) => {
        e.preventDefault();
        try {
            if (!createForm.name || !createForm.email || !createForm.password) {
                alert('Please fill in all required fields');
                return;
            }

            if (createForm.password.length < 6) {
                alert('Password must be at least 6 characters');
                return;
            }

            await userService.createAdmin(createForm);
            setShowCreateModal(false);
            setCreateForm({
                name: '',
                email: '',
                password: '',
                modulesAccess: getModuleAccess(),
            });
            fetchAdmins();
            alert('Admin created successfully!');
        } catch (error) {
            alert(error.response?.data?.message || 'Error creating admin');
        }
    };

    const handleCreateModuleToggle = (module) => {
        setCreateForm({
            ...createForm,
            modulesAccess: {
                ...createForm.modulesAccess,
                [module]: !createForm.modulesAccess[module],
            },
        });
    };

    const handleEditAdmin = (admin) => {
        setEditingAdmin(admin);
        setEditForm({
            name: admin.name,
            email: admin.email,
            password: '', // Leave empty, only update if provided
            modulesAccess: getModuleAccess(admin.modulesAccess),
        });
        setShowEditModal(true);
    };

    const handleUpdateAdmin = async (e) => {
        e.preventDefault();
        try {
            if (!editForm.name || !editForm.email) {
                alert('Please fill in all required fields');
                return;
            }

            if (editForm.password && editForm.password.length < 6) {
                alert('Password must be at least 6 characters');
                return;
            }

            const updateData = {
                name: editForm.name,
                email: editForm.email,
                modulesAccess: editForm.modulesAccess,
            };

            // Only include password if provided
            if (editForm.password) {
                updateData.password = editForm.password;
            }

            await userService.updateUser(editingAdmin._id, updateData);
            setShowEditModal(false);
            setEditingAdmin(null);
            setEditForm({
                name: '',
                email: '',
                password: '',
                modulesAccess: {
                    employee: false,
                    finance: false,
                    sales: false,
                    hrm: false,
                },
            });
            fetchAdmins();
            alert('Admin updated successfully!');
        } catch (error) {
            alert(error.response?.data?.message || 'Error updating admin');
        }
    };

    const handleEditModuleToggle = (module) => {
        setEditForm({
            ...editForm,
            modulesAccess: {
                ...editForm.modulesAccess,
                [module]: !editForm.modulesAccess[module],
            },
        });
    };

    const handleDeleteAdmin = async (adminId, adminName) => {
        if (!window.confirm(`Are you sure you want to delete admin "${adminName}"? This action cannot be undone.`)) {
            return;
        }

        try {
            await userService.deleteUser(adminId);
            fetchAdmins();
            alert('Admin deleted successfully!');
        } catch (error) {
            alert(error.response?.data?.message || 'Error deleting admin');
        }
    };

    return (
        <div className="employee-list-page fade-in">
            {/* Header Row */}
            <div className="employee-page-header">
                <div className="header-title-group">
                    <h1 className="page-title">Settings</h1>
                    <p className="page-subtitle">Manage admin access and application configuration</p>
                </div>
                <div className="header-actions">
                    {isSuperAdmin && (
                        <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
                            <FiPlus /> Create Admin
                        </button>
                    )}
                </div>
            </div>

            {loadError && (
                <div role="alert" style={{ marginBottom: '16px', padding: '12px 16px', border: '1px solid #fecaca', borderRadius: '8px', background: '#fef2f2', color: '#991b1b' }}>
                    {loadError}
                </div>
            )}

            {/* Stats Cards */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '16px',
                marginBottom: '24px'
            }}>
                {/* Total Admins */}
                <div style={{
                    background: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '12px',
                    padding: '20px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px'
                }}>
                    <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '20px'
                    }}>
                        <FiUsers />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {admins.length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Total Admins
                        </div>
                    </div>
                </div>

                {/* Active */}
                <div style={{
                    background: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '12px',
                    padding: '20px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px'
                }}>
                    <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '20px'
                    }}>
                        <FiCheckCircle />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {admins.filter(a => a.isActive !== false).length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Active
                        </div>
                    </div>
                </div>

                {/* Finance Access */}
                <div style={{
                    background: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '12px',
                    padding: '20px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px'
                }}>
                    <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '20px'
                    }}>
                        <FiDollarSign />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {admins.filter(a => a.modulesAccess?.finance).length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Finance Access
                        </div>
                    </div>
                </div>

                {/* HRM Access */}
                <div style={{
                    background: 'white',
                    border: '1px solid #e5e7eb',
                    borderRadius: '12px',
                    padding: '20px 24px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px'
                }}>
                    <div style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '12px',
                        background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'white',
                        fontSize: '20px'
                    }}>
                        <FiBriefcase />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {admins.filter(a => a.modulesAccess?.hrm).length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            HRM Access
                        </div>
                    </div>
                </div>
            </div>

            {/* Horizontal Toolbar */}
            <div className="employee-toolbar-horizontal" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div className="toolbar-search">
                    <FiSearch className="search-icon" />
                    <input
                        type="text"
                        placeholder={activeTab === 'admins' ? 'Search admins by name or email...' : 'Search any user by name or email...'}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>
                {isSuperAdmin && (
                    <div style={{ display: 'flex', gap: '8px', background: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
                        <button
                            type="button"
                            className={`btn btn-sm ${activeTab === 'admins' ? 'btn-primary' : 'btn-secondary'}`}
                            style={activeTab !== 'admins' ? { background: 'transparent', border: 'none', color: '#475569' } : undefined}
                            onClick={() => setActiveTab('admins')}
                        >
                            Admins ({admins.length})
                        </button>
                        <button
                            type="button"
                            className={`btn btn-sm ${activeTab === 'all-users' ? 'btn-primary' : 'btn-secondary'}`}
                            style={activeTab !== 'all-users' ? { background: 'transparent', border: 'none', color: '#475569' } : undefined}
                            onClick={() => setActiveTab('all-users')}
                        >
                            <FiKey size={13} /> All Users &amp; Passwords ({allUsers.length})
                        </button>
                    </div>
                )}
            </div>

            {/* Content */}
            <div className="employee-content-wrapper">
                {activeTab === 'admins' ? (
                    loading ? <div style={{ padding: '20px', textAlign: 'center' }}><Loader /></div> : (
                        <AdminTable
                            admins={admins}
                            isSuperAdmin={isSuperAdmin}
                            onToggleModule={handleModuleToggle}
                            onEdit={handleEditAdmin}
                            onResetPassword={(adminUser) => setPasswordTargetUser(adminUser)}
                            onDelete={handleDeleteAdmin}
                        />
                    )
                ) : (
                    usersLoading ? <div style={{ padding: '20px', textAlign: 'center' }}><Loader /></div> : (
                        <div className="table-container-responsive">
                            <table className="table">
                                <thead>
                                    <tr>
                                        <th>Name</th>
                                        <th>Email</th>
                                        <th>Role</th>
                                        <th>Department</th>
                                        <th>Organization</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: 'right' }}>Password Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {allUsers.length > 0 ? allUsers.map((person) => {
                                        const personRole = typeof person.role === 'object' ? (person.role?.name || person.role?.slug) : person.role;
                                        return (
                                            <tr key={person._id}>
                                                <td style={{ fontWeight: 600 }}>{person.name}</td>
                                                <td style={{ color: 'var(--text-muted)' }}>{person.email}</td>
                                                <td>
                                                    <span className="badge badge-info" style={{ textTransform: 'capitalize' }}>
                                                        {String(personRole || 'employee').replace(/_/g, ' ')}
                                                    </span>
                                                </td>
                                                <td>{person.department || '-'}</td>
                                                <td>{person.company?.name || '-'}</td>
                                                <td>
                                                    <span className={`badge badge-${person.isActive !== false ? 'success' : 'secondary'}`}>
                                                        {person.isActive !== false ? 'Active' : 'Inactive'}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: 'right' }}>
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-secondary"
                                                        onClick={() => setPasswordTargetUser(person)}
                                                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#1d4ed8', borderColor: '#bfdbfe', background: '#eff6ff' }}
                                                    >
                                                        <FiKey size={13} /> Generate New Password
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    }) : (
                                        <tr>
                                            <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                                                No users found matching your search
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    )
                )}
            </div>

            {/* Create Admin Modal */}
            {isSuperAdmin && (
                <Modal isOpen={showCreateModal} onClose={() => setShowCreateModal(false)} title="Create Admin">
                    <form className="settings-admin-form" onSubmit={handleCreateAdmin}>
                        <div className="form-group">
                            <label className="form-label">Name *</label>
                            <input
                                type="text"
                                className="form-input"
                                value={createForm.name}
                                onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                                required
                                placeholder="Admin name"
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Email *</label>
                            <input
                                type="email"
                                className="form-input"
                                value={createForm.email}
                                onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                                required
                                placeholder="admin@example.com"
                            />
                        </div>

                        <div className="form-group">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                <label className="form-label" style={{ margin: 0 }}>Password *</label>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => setCreateForm({ ...createForm, password: createStrongPassword(12) })}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                                >
                                    <FiRefreshCw size={12} /> Auto-Generate
                                </button>
                            </div>
                            <input
                                type="text"
                                className="form-input"
                                value={createForm.password}
                                onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                                required
                                placeholder="Minimum 6 characters"
                                minLength={6}
                            />
                            <small style={{ color: 'var(--text-secondary)', fontSize: '12px', marginTop: '4px', display: 'block' }}>
                                Password must be at least 6 characters long
                            </small>
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ marginBottom: '12px', display: 'block' }}>
                                Module Access
                            </label>
                            <div className="admin-module-access-list">
                                {ADMIN_MODULES.map(({ key: module, label }) => (
                                    <label key={module} className="admin-module-option">
                                        <input
                                            type="checkbox"
                                            checked={createForm.modulesAccess[module]}
                                            onChange={() => handleCreateModuleToggle(module)}
                                        />
                                        <span>{label}</span>
                                    </label>
                                ))}
                            </div>
                            <small style={{ color: 'var(--text-secondary)', fontSize: '12px', marginTop: '8px', display: 'block' }}>
                                Select which modules this admin can access. Admins will only have access to selected modules.
                            </small>
                        </div>

                        <div className="admin-modal-actions" style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowCreateModal(false)}
                            >
                                Cancel
                            </button>
                            <button type="submit" className="btn btn-primary">
                                Create Admin
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            {/* Edit Admin Modal */}
            {isSuperAdmin && editingAdmin && (
                <Modal isOpen={showEditModal} onClose={() => {
                    setShowEditModal(false);
                    setEditingAdmin(null);
                }} title="Edit Admin">
                    <form className="settings-admin-form" onSubmit={handleUpdateAdmin}>
                        <div className="form-group">
                            <label className="form-label">Name *</label>
                            <input
                                type="text"
                                className="form-input"
                                value={editForm.name}
                                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                                required
                                placeholder="Admin name"
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Email *</label>
                            <input
                                type="email"
                                className="form-input"
                                value={editForm.email}
                                onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                                required
                                placeholder="admin@example.com"
                            />
                        </div>

                        <div className="form-group">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                <label className="form-label" style={{ margin: 0 }}>Password (Leave empty to keep current)</label>
                                <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => setEditForm({ ...editForm, password: createStrongPassword(12) })}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                                >
                                    <FiRefreshCw size={12} /> Auto-Generate
                                </button>
                            </div>
                            <input
                                type="text"
                                className="form-input"
                                value={editForm.password}
                                onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                                placeholder="Enter new password (min 6 characters)"
                                minLength={6}
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label" style={{ marginBottom: '12px', display: 'block' }}>
                                Module Access
                            </label>
                            <div className="admin-module-access-list">
                                {ADMIN_MODULES.map(({ key: module, label }) => (
                                    <label key={module} className="admin-module-option">
                                        <input
                                            type="checkbox"
                                            checked={editForm.modulesAccess[module]}
                                            onChange={() => handleEditModuleToggle(module)}
                                        />
                                        <span>{label}</span>
                                    </label>
                                ))}
                            </div>
                        </div>

                        <div className="admin-modal-actions" style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => setShowEditModal(false)}
                            >
                                Cancel
                            </button>
                            <button type="submit" className="btn btn-primary">
                                Update Admin
                            </button>
                        </div>
                    </form>
                </Modal>
            )}

            <ResetUserPasswordModal
                isOpen={Boolean(passwordTargetUser)}
                onClose={() => setPasswordTargetUser(null)}
                targetUser={passwordTargetUser}
            />
        </div>
    );
};

export default Settings;
