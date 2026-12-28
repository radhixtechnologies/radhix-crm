import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiCopy, FiMail, FiSend, FiTrash2, FiX, FiCheck } from 'react-icons/fi';
import { userService } from '../../services/userService';

const ROLE_OPTIONS = [
  { value: 'sales_employee', label: 'Sales Executive', department: 'Sales' },
  { value: 'sales_manager', label: 'Sales Manager', department: 'Sales' },
  { value: 'hrm_employee', label: 'HR Executive', department: 'HR' },
  { value: 'hrm_manager', label: 'HR Manager', department: 'HR' },
  { value: 'finance_employee', label: 'Finance Executive', department: 'Finance' },
  { value: 'operations_employee', label: 'Operations Executive', department: 'Operations' },
  { value: 'employee', label: 'General Employee', department: 'IT' },
  { value: 'admin', label: 'Workspace Admin', department: 'Management' },
];

const TeamInviteModal = ({ isOpen, onClose }) => {
  const [invites, setInvites] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [createdResult, setCreatedResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    roleSlug: 'sales_employee',
    department: 'Sales',
    designation: '',
  });

  const loadInvites = async () => {
    setLoadingInvites(true);
    try {
      const res = await userService.getInvites();
      if (res.data?.success) {
        setInvites(res.data.data || []);
      }
    } catch {
      // ignore load failure silently
    } finally {
      setLoadingInvites(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setError('');
      setCreatedResult(null);
      loadInvites();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const res = await userService.createInvite(form);
      if (res.data?.success) {
        setCreatedResult(res.data.data);
        setForm({
          name: '',
          email: '',
          roleSlug: 'sales_employee',
          department: 'Sales',
          designation: '',
        });
        await loadInvites();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send team invitation');
    } finally {
      setSending(false);
    }
  };

  const handleRevoke = async (id) => {
    try {
      await userService.revokeInvite(id);
      await loadInvites();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke invitation');
    }
  };

  const handleCopy = () => {
    if (!createdResult?.inviteUrl) return;
    navigator.clipboard.writeText(createdResult.inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pendingInvites = invites.filter((inv) => inv.status === 'pending');

  return createPortal(
    <div
      className="modal-overlay"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.6)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99995,
        padding: '16px',
      }}
    >
      <div
        className="modal-content"
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'var(--surface, #ffffff)',
          border: '1px solid var(--border, #e2e8f0)',
          borderRadius: '16px',
          maxWidth: '620px',
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: 'var(--text-primary, #0f172a)' }}>
              Invite Team Member
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '13px', color: 'var(--text-secondary, #64748b)' }}>
              Send a secure invite link so your teammate sets their own password and joins immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
          >
            <FiX size={20} />
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: '8px',
              padding: '10px 12px',
              fontSize: '13px',
              marginBottom: '14px',
            }}
          >
            {error}
          </div>
        )}

        {createdResult && (
          <div
            style={{
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              borderRadius: '10px',
              padding: '14px',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#065f46', marginBottom: '6px' }}>
              {createdResult.emailSent
                ? `Invite emailed to ${createdResult.invite?.email}`
                : `Invite link ready for ${createdResult.invite?.email}`}
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                readOnly
                value={createdResult.inviteUrl}
                style={{
                  flex: 1,
                  minWidth: '180px',
                  fontSize: '12px',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #a7f3d0',
                  background: '#ffffff',
                  color: '#0f172a',
                }}
              />
              <button type="button" className="btn btn-sm btn-secondary" onClick={handleCopy}>
                {copied ? <FiCheck /> : <FiCopy />} {copied ? 'Copied' : 'Copy Link'}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                Colleague Name
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Neha Sharma"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                Work Email *
              </label>
              <input
                type="email"
                required
                className="form-input"
                placeholder="colleague@company.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                Role Access
              </label>
              <select
                className="form-input"
                value={form.roleSlug}
                onChange={(e) => {
                  const opt = ROLE_OPTIONS.find((r) => r.value === e.target.value);
                  setForm({
                    ...form,
                    roleSlug: e.target.value,
                    department: opt?.department || form.department,
                  });
                }}
              >
                {ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                Designation (optional)
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Senior Inside Sales"
                value={form.designation}
                onChange={(e) => setForm({ ...form, designation: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn btn-primary" disabled={sending}>
              <FiSend /> {sending ? 'Generating Invite...' : 'Send Invite'}
            </button>
          </div>
        </form>

        <div style={{ marginTop: '22px', paddingTop: '16px', borderTop: '1px solid var(--border, #e2e8f0)' }}>
          <h4 style={{ margin: '0 0 10px', fontSize: '13.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FiMail /> Pending Invitations ({pendingInvites.length})
          </h4>
          {loadingInvites ? (
            <p style={{ fontSize: '12.5px', color: '#64748b' }}>Loading invitations...</p>
          ) : pendingInvites.length === 0 ? (
            <p style={{ fontSize: '12.5px', color: '#64748b', margin: 0 }}>No pending invitations.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {pendingInvites.map((inv) => (
                <div
                  key={inv._id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--border, #e2e8f0)',
                    fontSize: '12.5px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>{inv.name || inv.email}</div>
                    <div style={{ color: '#64748b', fontSize: '11.5px' }}>
                      {inv.email} · {String(inv.roleSlug || '').replace(/_/g, ' ')} · Expires{' '}
                      {new Date(inv.expiresAt).toLocaleDateString('en-IN')}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => handleRevoke(inv._id)}
                    title="Revoke invite"
                    style={{ color: '#dc2626' }}
                  >
                    <FiTrash2 />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default TeamInviteModal;
