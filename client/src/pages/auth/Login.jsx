import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

import { MdEmail, MdLock, MdVisibility, MdVisibilityOff } from "react-icons/md";
import { FiCheckCircle, FiLogIn } from "react-icons/fi";
import { IoShieldCheckmark } from "react-icons/io5";
import "../../styles/forms.css";
import "../../styles/globals.css";
import "../../styles/login.css";

const Login = () => {
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    rememberMe: false,
  });
  const [requiresCode, setRequiresCode] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "email" || name === "password") { setCode(""); setRequiresCode(false); }
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await login(formData.email, formData.password, code);
      if (response?.requiresTwoFactor) {
        setRequiresCode(true);
        setCode('');
        if (code) setError(response.message);
        return;
      }

      if (response && response.success) {
        const loggedRole = typeof response.data?.role === 'string' ? response.data.role : response.data?.role?.slug;
        setTimeout(() => {
          if (response.data?.mustChangePassword) {
            navigate('/change-password');
          } else {
            navigate(loggedRole === 'freelancer' ? "/freelancer" : "/dashboard");
          }
        }, 100);
      } else {
        setError(
          response?.message || "Login failed. Please check your credentials."
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-split-shell">
        <div className="login-hero-pane">
          <div className="login-brand-bar">
            <img
              src="/radhix-logo.png"
              alt="Radhix Technologies"
              className="login-logo-pill"
            />
            <span className="login-edition-badge">Enterprise SaaS Platform</span>
          </div>

          <h1>Run your entire revenue engine from one command center.</h1>
          <p className="login-hero-subtitle">
            Track daily team calling, automate lead follow-ups, generate GST invoices, and monitor
            multi-industry operations in real time.
          </p>

          <ul className="login-feature-list">
            <li>
              <FiCheckCircle /> Daily Sales Activity, Call Tracking & Follow-up Timeline
            </li>
            <li>
              <FiCheckCircle /> Multi-Industry Pipelines, Quotations & 18% GST Billing
            </li>
            <li>
              <FiCheckCircle /> Role-Based Team Access, API Keys & Automated Reminders
            </li>
          </ul>

          <div className="login-trust-pill">
            <IoShieldCheckmark size={16} color="#34d399" />
            <span>256-bit TLS Encrypted Workspace • 2FA Ready</span>
          </div>
        </div>

        <div className="login-auth-card">
          <div className="login-mobile-brand">
            <img
              src="/radhix-logo.png"
              alt="Radhix Technologies"
              className="login-card-logo"
            />
          </div>

          <div className="login-card-header">
            <h2>Welcome back</h2>
            <p>Sign in to access your team workspace</p>
          </div>

          {error && (
            <div className="login-alert login-alert-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="login-field">
              <label htmlFor="login-email">Email Address</label>
              <div className="login-input-wrap">
                <MdEmail className="login-input-icon" />
                <input
                  id="login-email"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  placeholder="name@company.com"
                />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="login-password">Password</label>
              <div className="login-input-wrap">
                <MdLock className="login-input-icon" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  className="login-eye-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <MdVisibility size={18} /> : <MdVisibilityOff size={18} />}
                </button>
              </div>
            </div>

            <div className="login-options-row">
              <label className="login-remember-label" htmlFor="rememberMe">
                <input
                  type="checkbox"
                  name="rememberMe"
                  id="rememberMe"
                  checked={formData.rememberMe}
                  onChange={handleChange}
                />
                <span>Remember me</span>
              </label>
              <Link to="/forgot-password" className="login-forgot-link">
                Forgot password?
              </Link>
            </div>

            {requiresCode && (
              <div className="login-2fa-box">
                <label htmlFor="login-2fa-code">Authenticator or recovery code</label>
                <input
                  id="login-2fa-code"
                  autoFocus
                  required
                  autoComplete="one-time-code"
                  maxLength={32}
                  value={code}
                  onChange={(event) => setCode(event.target.value.trim())}
                  placeholder="Enter 6-digit code"
                />
              </div>
            )}

            <button type="submit" disabled={loading} className="login-submit-btn">
              {!loading && <FiLogIn size={16} />}
              {loading ? "Signing in..." : requiresCode ? "Verify and sign in" : "Sign In"}
            </button>
          </form>

          <div className="login-card-footer">
            <span>New business? </span>
            <Link to="/signup">Start 14-Day Free Trial →</Link>
          </div>

          <div className="login-security-footnote">
            <IoShieldCheckmark size={14} color="#10b981" />
            <span>Your workspace data is protected & encrypted</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
