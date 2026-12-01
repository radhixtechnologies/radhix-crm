import { useEffect, useState } from 'react';
import { FiCheck, FiCopy, FiEye, FiEyeOff, FiKey, FiRefreshCw } from 'react-icons/fi';
import Modal from './Modal';
import { authService } from '../../services/authService';

export const createStrongPassword = (length = 12) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789@#';
  const bytes = new Uint32Array(length);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * chars.length);
    }
  }
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

const ResetUserPasswordModal = ({ isOpen, onClose, targetUser, onSuccess }) => {
  const [customPassword, setCustomPassword] = useState('');
  const [showPassword, setShowPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [resultCreds, setResultCreds] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCustomPassword('');
      setShowPassword(true);
      setError('');
      setResultCreds(null);
      setCopied(false);
    }
  }, [isOpen, targetUser?._id]);

  if (!targetUser) return null;

  const userId = targetUser.userId || targetUser._id;
  const userName = targetUser.name || targetUser.user?.name || 'User';
  const userEmail = targetUser.email || targetUser.user?.email || '';
  const userRole = targetUser.roleLabel || (typeof targetUser.role === 'object' ? targetUser.role?.name : targetUser.role) || '';

  const handleAutoGenerate = async () => {
    if (!userId) return;
    setSaving(true);
    setError('');
    try {
      const res = await authService.generateTemporaryPassword(userId);
      const generated = res?.temporaryPassword || res?.credentials?.password;
      const creds = {
        name: res?.credentials?.name || userName,
        email: res?.credentials?.email || userEmail,
        password: generated,
      };
      setResultCreds(creds);
      if (onSuccess) onSuccess(creds);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate temporary password.');
    } finally {
      setSaving(false);
    }
  };

  const handleCustomSubmit = async (e) => {
    e.preventDefault();
    if (!userId) return;
    if (!customPassword || customPassword.length < 6) {
      setError('Password kam se kam 6 characters ka hona chahiye.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await authService.adminResetPassword(userId, customPassword);
      const creds = {
        name: res?.credentials?.name || userName,
        email: res?.credentials?.email || userEmail,
        password: customPassword,
      };
      setResultCreds(creds);
      if (onSuccess) onSuccess(creds);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCredentials = () => {
    if (!resultCreds) return;
    const text = [
      `Login Credentials (${resultCreds.name})`,
      `URL: ${window.location.origin}/login`,
      `Email: ${resultCreds.email}`,
      `New Password: ${resultCreds.password}`,
    ].join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Generate / Reset Password${userName ? ` — ${userName}` : ''}`}
      size="sm"
    >
      <div style={{ padding: '4px 0 8px' }}>
        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            padding: '12px 14px',
            marginBottom: '16px',
            fontSize: '13px',
          }}
        >
          <div style={{ fontWeight: 600, color: '#0f172a' }}>{userName}</div>
          {userEmail && <div style={{ color: '#475569', marginTop: '2px' }}>{userEmail}</div>}
          {userRole && (
            <div style={{ color: '#64748b', fontSize: '12px', marginTop: '4px', textTransform: 'capitalize' }}>
              Role: {String(userRole).replace(/_/g, ' ')}
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              borderRadius: '8px',
              padding: '10px 12px',
              marginBottom: '14px',
              fontSize: '13px',
            }}
          >
            {error}
          </div>
        )}

        {resultCreds ? (
          <div>
            <div
              style={{
                background: '#ecfdf5',
                border: '1px solid #a7f3d0',
                borderRadius: '10px',
                padding: '14px',
                marginBottom: '16px',
              }}
            >
              <div style={{ fontWeight: 600, color: '#065f46', marginBottom: '8px', fontSize: '14px' }}>
                New Password Ready (Active sessions logged out)
              </div>
              <div style={{ fontSize: '13px', color: '#064e3b', lineHeight: 1.7 }}>
                <div>
                  <strong>Email:</strong> {resultCreds.email}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong>New Password:</strong>
                  <code
                    style={{
                      background: '#ffffff',
                      border: '1px solid #a7f3d0',
                      borderRadius: '6px',
                      padding: '2px 8px',
                      fontSize: '14px',
                      fontWeight: 700,
                      color: '#047857',
                    }}
                  >
                    {resultCreds.password}
                  </code>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleCopyCredentials}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                {copied ? <FiCheck /> : <FiCopy />}
                {copied ? 'Copied!' : 'Copy Credentials'}
              </button>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : (
          <>
            <div
              style={{
                background: '#eff6ff',
                border: '1px solid #bfdbfe',
                borderRadius: '10px',
                padding: '14px',
                marginBottom: '18px',
              }}
            >
              <div style={{ fontWeight: 600, color: '#1e3a8a', fontSize: '13px', marginBottom: '6px' }}>
                Quick 1-Click Auto-Generate
              </div>
              <p style={{ margin: '0 0 10px', fontSize: '12px', color: '#1e40af' }}>
                Generates a secure random password immediately and logs out previous active sessions.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAutoGenerate}
                disabled={saving}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', width: '100%', justifyContent: 'center' }}
              >
                <FiKey /> {saving ? 'Generating...' : 'Auto-Generate New Password'}
              </button>
            </div>

            <form onSubmit={handleCustomSubmit}>
              <div className="form-group" style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="form-label" style={{ margin: 0 }}>
                    Or Set Custom Password
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => setCustomPassword(createStrongPassword(12))}
                    disabled={saving}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px' }}
                  >
                    <FiRefreshCw size={12} /> Random Fill
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="form-input"
                    value={customPassword}
                    onChange={(e) => setCustomPassword(e.target.value)}
                    placeholder="Enter at least 6 characters"
                    minLength={6}
                    style={{ paddingRight: '40px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#64748b',
                    }}
                  >
                    {showPassword ? <FiEyeOff /> : <FiEye />}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={saving || customPassword.length < 6}
                >
                  {saving ? 'Saving...' : 'Save Custom Password'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </Modal>
  );
};

export default ResetUserPasswordModal;
