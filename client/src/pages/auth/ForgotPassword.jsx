import { useState } from 'react';
import { Link } from 'react-router-dom';
import { authService } from '../../services/authService';
import '../../styles/forms.css';
import '../../styles/globals.css';
import '../../styles/login.css';

const ForgotPassword = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(false);
    setLoading(true);

    try {
      const response = await authService.forgotPassword(email);
      if (response.success) {
        setSuccess(true);
      } else {
        setError(response.message || 'Failed to send reset email');
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Something went wrong. Please try again.');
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
            <h2>Forgot Password</h2>
            <p>
              Enter your email address and we'll send you a secure link to reset your password.
            </p>
          </div>

          {error && (
            <div className="login-alert login-alert-error">
              {error}
            </div>
          )}

          {success && (
            <div className="login-alert login-alert-success">
              If an account with that email exists, a password reset link has been sent to your email.
              Please check your inbox and follow the instructions.
            </div>
          )}

          {!success && (
            <form onSubmit={handleSubmit} className="login-form">
              <div className="login-field">
                <label htmlFor="forgot-email">Email Address</label>
                <div className="login-input-wrap no-icon">
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="name@company.com"
                    disabled={loading}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="login-submit-btn"
                disabled={loading}
              >
                {loading ? 'Sending...' : 'Send Reset Link'}
              </button>
            </form>
          )}

          <div className="login-card-footer">
            <Link to="/login">← Back to Sign In</Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForgotPassword;









