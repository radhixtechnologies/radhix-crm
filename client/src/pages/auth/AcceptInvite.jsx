import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FiCheckCircle, FiLock, FiMail, FiUser, FiArrowRight, FiAlertCircle } from 'react-icons/fi';
import { MdVisibility, MdVisibilityOff } from 'react-icons/md';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import './Signup.css';

const AcceptInvite = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { acceptInvite } = useAuth();

  const [loading, setLoading] = useState(true);
  const [inviteInfo, setInviteInfo] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let active = true;
    authService
      .getInviteDetails(token)
      .then((res) => {
        if (!active) return;
        if (res.success) {
          setInviteInfo(res.data);
          setName(res.data.name || '');
        } else {
          setLoadError(res.message || 'Invalid invitation link');
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.response?.data?.message || 'Invitation link is invalid or expired.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await acceptInvite(token, { name, password });
      if (res?.success) {
        navigate('/dashboard', { replace: true });
      } else {
        setSubmitError(res?.message || 'Failed to activate account.');
      }
    } catch (err) {
      setSubmitError(err.response?.data?.message || 'Failed to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="saas-signup-shell">
      <div className="saas-signup-card" style={{ maxWidth: '480px', width: '100%' }}>
        {loading ? (
          <div style={{ textAlign: 'center', padding: '32px 12px', color: '#64748b' }}>
            Verifying your workspace invitation...
          </div>
        ) : loadError ? (
          <div style={{ textAlign: 'center', padding: '16px 8px' }}>
            <FiAlertCircle size={40} color="#dc2626" style={{ marginBottom: '12px' }} />
            <h2 style={{ margin: '0 0 8px', color: '#0f172a' }}>Invitation Unavailable</h2>
            <p style={{ color: '#475569', fontSize: '14px', marginBottom: '20px' }}>{loadError}</p>
            <Link to="/login" className="saas-submit-btn" style={{ textDecoration: 'none', width: '100%' }}>
              Go to Sign In
            </Link>
          </div>
        ) : (
          <>
            <div className="saas-card-head">
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <FiCheckCircle size={22} color="#10b981" />
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#059669', letterSpacing: '0.05em' }}>
                  TEAM INVITATION
                </span>
              </div>
              <h2>Join {inviteInfo.companyName}</h2>
              <p>
                You were invited as{' '}
                <strong style={{ textTransform: 'capitalize' }}>
                  {String(inviteInfo.roleSlug || 'team member').replace(/_/g, ' ')}
                </strong>{' '}
                ({inviteInfo.department}). Set your password below to start.
              </p>
            </div>

            {submitError && (
              <div className="saas-signup-alert" role="alert">
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="saas-signup-form">
              <div className="saas-field">
                <label>Invited Email</label>
                <div className="saas-input-wrap">
                  <FiMail />
                  <input type="email" value={inviteInfo.email} disabled />
                </div>
              </div>

              <div className="saas-field">
                <label htmlFor="invite-name">Your Full Name *</label>
                <div className="saas-input-wrap">
                  <FiUser />
                  <input
                    id="invite-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your name"
                  />
                </div>
              </div>

              <div className="saas-field">
                <label htmlFor="invite-password">Create Your Password *</label>
                <div className="saas-input-wrap">
                  <FiLock />
                  <input
                    id="invite-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                  />
                  <button
                    type="button"
                    className="saas-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? <MdVisibility size={18} /> : <MdVisibilityOff size={18} />}
                  </button>
                </div>
              </div>

              <button type="submit" className="saas-submit-btn" disabled={submitting}>
                {submitting ? 'Activating Account...' : 'Accept Invite & Enter Workspace'}
                {!submitting && <FiArrowRight />}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};

export default AcceptInvite;
