import { FiEdit, FiTrash2, FiUser, FiKey } from 'react-icons/fi';
import { ADMIN_MODULES } from '../../constants/adminModules';
import '../../styles/employee/employees.css';

const AdminTable = ({ admins, isSuperAdmin, onToggleModule, onEdit, onResetPassword, onDelete }) => {

    // Helper to generate initials
    const getInitials = (name) => {
        if (!name) return '??';
        const parts = name.split(' ');
        if (parts.length >= 2) {
            return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        }
        return name.substring(0, 2).toUpperCase();
    };

    return (
        <div className="table-container-responsive">
            <table className="table">
                <thead>
                    <tr>
                        <th style={{ width: '30%' }}>Admin Name</th>
                        <th style={{ width: '25%' }}>Email</th>
                        {ADMIN_MODULES.map(({ key, label }) => (
                            <th className="text-center" key={key}>{label}</th>
                        ))}
                        {isSuperAdmin && <th style={{ width: '5%' }}>Actions</th>}
                    </tr>
                </thead>
                <tbody>
                    {admins.length > 0 ? (
                        admins.map((admin) => (
                            <tr key={admin._id}>
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                        <div className="employee-avatar-table">
                                            <span>{getInitials(admin.name)}</span>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '14px' }}>{admin.name}</span>
                                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                                                {admin.role === 'super_admin' || admin.role === 'super-admin' ? 'Super Admin' : 'Admin'}
                                            </span>
                                        </div>
                                    </div>
                                </td>
                                <td>
                                    <span style={{ color: 'var(--text-muted)', fontSize: '14px' }}>{admin.email}</span>
                                </td>
                                {ADMIN_MODULES.map(({ key, label }) => (
                                    <td className="text-center" key={key}>
                                        <div style={{ display: 'flex', justifyContent: 'center' }}>
                                            <input
                                                type="checkbox"
                                                checked={admin.modulesAccess?.[key] || false}
                                                onChange={() => onToggleModule(admin._id, key, admin.modulesAccess?.[key])}
                                                style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--primary)' }}
                                                title={`Toggle ${label} Access`}
                                            />
                                        </div>
                                    </td>
                                ))}
                                {isSuperAdmin && (
                                    <td>
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <button
                                                className="btn btn-sm btn-secondary"
                                                onClick={() => onResetPassword && onResetPassword(admin)}
                                                title="Generate / Reset New Password"
                                                style={{ color: '#1d4ed8', borderColor: '#bfdbfe', background: '#eff6ff' }}
                                            >
                                                <FiKey />
                                            </button>
                                            <button
                                                className="btn btn-sm btn-secondary"
                                                onClick={() => onEdit(admin)}
                                                title="Edit Admin"
                                            >
                                                <FiEdit />
                                            </button>
                                            <button
                                                className="btn btn-sm"
                                                style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fecaca' }}
                                                onClick={() => onDelete(admin._id, admin.name)}
                                                title="Delete Admin"
                                            >
                                                <FiTrash2 />
                                            </button>
                                        </div>
                                    </td>
                                )}
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={ADMIN_MODULES.length + (isSuperAdmin ? 3 : 2)} style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                                    <FiUser size={32} style={{ opacity: 0.5 }} />
                                    <span>No admins found matching your search</span>
                                </div>
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};

export default AdminTable;
