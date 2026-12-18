import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { authService } from '../../services/authService';
import '../../styles/forms.css';
import '../../styles/globals.css';
import '../../styles/login.css';

const ResetPassword = () => {
  const { resettoken: rawToken } = useParams();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({ password: '', confirmPassword: '' });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resettoken, setResettoken] = useState(null);

  useEffect(() => {
    // Decode the token from URL (handle URL encoding)
    if (rawToken) {
      try {
        // Decode URI component to handle any encoding
        const decodedToken = decodeURIComponent(rawToken);
        setResettoken(decodedToken);
        
        // Log for debugging (remove in production)
        console.log('Reset token received:', decodedToken ? 'Token present' : 'No token');
      } catch (err) {
        console.error('Error decoding reset token:', err);
        setError('Invalid reset token format');
      }
    } else {
      setError('No reset token provided. Please use the link from your email.');
    }
  }, [rawToken]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 6) {
      setError('Password must be at least 6 characters long');
      return;
    }

    if (!resettoken) {
      setError('Invalid reset token. Please use the link from your email.');
      return;
    }

    setLoading(true);

    try {
      const response = await authService.resetPassword(resettoken, formData.password);
      if (response.success) {
        setSuccess(true);
        setTimeout(() => {
          navigate('/login');
        }, 3000);
      } else {
        setError(response.message || 'Failed to reset password');
      }
    } catch (err) {
      console.error('Password reset error:', err);
      const errorMessage = err.response?.data?.message || err.message || 'Something went wrong. Please try again.';
      setError(errorMessage);
      
      // If token is invalid/expired, provide helpful message
      if (errorMessage.includes('Invalid') || errorMessage.includes('expired') || errorMessage.includes('token')) {
        setError(`${errorMessage} Please request a new password reset link.`);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-center-shell">
        <div className="login-auth-card">
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '18px' }}>
            <img
              src="/radhix-logo.png"
              alt="Radhix Technologies"
              className="login-card-logo"
            />
          </div>

          <div className="login-card-header centered">
            <h2>Reset Password</h2>
            <p>Create a strong new password for your workspace</p>
          </div>

          {error && (
            <div className="login-alert login-alert-error">
              <div>{error}</div>
              {(error.includes('Invalid') || error.includes('expired') || error.includes('token')) && (
                <Link to="/forgot-password" className="login-alert-link">
                  Request a new password reset link
                </Link>
              )}
            </div>
          )}

          {success && (
            <div className="login-alert login-alert-success">
              Password reset successfully! Redirecting to login page...
            </div>
          )}

          {!success && resettoken && (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="login-field">
                <label htmlFor="reset-password">New Password</label>
                <div className="login-input-wrap no-icon">
                  <input
                    id="reset-password"
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleChange}
                    required
                    placeholder="Enter new password"
                    disabled={loading}
                    minLength={6}
                  />
                </div>
              </div>

              <div className="login-field">
                <label htmlFor="reset-confirm-password">Confirm Password</label>
                <div className="login-input-wrap no-icon">
                  <input
                    id="reset-confirm-password"
                    type="password"
                    name="confirmPassword"
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    required
                    placeholder="Confirm new password"
                    disabled={loading}
                    minLength={6}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="login-submit-btn"
                disabled={loading}
              >
                {loading ? 'Resetting...' : 'Reset Password'}
              </button>
            </form>
          )}

          {!success && !resettoken && !error && (
            <div style={{ textAlign: 'center', padding: '16px', color: '#64748b', fontSize: '13.5px' }}>
              <p style={{ margin: 0 }}>Validating reset token...</p>
            </div>
          )}

          <div className="login-card-footer">
            <Link to="/login">← Back to Sign In</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ResetPassword;


