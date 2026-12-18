import { useEffect, useState } from 'react';
import {
  FiCheckCircle,
  FiAlertCircle,
  FiCopy,
  FiDownload,
  FiKey,
  FiMail,
  FiPlus,
  FiSend,
  FiShield,
  FiTrash2,
  FiDatabase,
} from 'react-icons/fi';
import { integrationService } from '../../services/integrationService';
import toast from '../../utils/toast';
import Loader from '../../components/common/Loader';
import './IntegrationsSettings.css';

const IntegrationsSettings = () => {
  const [activeTab, setActiveTab] = useState('smtp'); // 'smtp' | 'api' | 'export'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [smtpForm, setSmtpForm] = useState({
    enabled: false,
    host: '',
    port: 587,
    secure: false,
    user: '',
    password: '',
    fromName: '',
    fromEmail: '',
    hasPassword: false,
  });
  const [testEmail, setTestEmail] = useState('');

  const [apiKeys, setApiKeys] = useState([]);
  const [webhookEndpoint, setWebhookEndpoint] = useState('');
  const [newKeyName, setNewKeyName] = useState('');
  const [revealedKey, setRevealedKey] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await integrationService.getSettings();
      if (res.data?.success) {
        const d = res.data.data;
        setSmtpForm({
          enabled: Boolean(d.smtp?.enabled),
          host: d.smtp?.host || '',
          port: d.smtp?.port || 587,
          secure: Boolean(d.smtp?.secure),
          user: d.smtp?.user || '',
          password: '',
          fromName: d.smtp?.fromName || '',
          fromEmail: d.smtp?.fromEmail || '',
          hasPassword: Boolean(d.smtp?.hasPassword),
        });
        setApiKeys(d.apiKeys || []);
        setWebhookEndpoint(d.webhookEndpoint || '');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load integration settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSaveSmtp = async (e) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const res = await integrationService.updateSmtp(smtpForm);
      if (res.data?.success) {
        const msg = res.data.message || 'SMTP settings saved!';
        setNotice(msg);
        toast.success(msg, 'Workspace SMTP');
        setSmtpForm((prev) => ({
          ...prev,
          password: '',
          hasPassword: res.data.data?.hasPassword || prev.hasPassword,
        }));
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update SMTP settings';
      setError(msg);
      toast.error(msg, 'SMTP Error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestSmtp = async () => {
    setTesting(true);
    setNotice('');
    setError('');
    try {
      const res = await integrationService.testSmtp({ ...smtpForm, testEmail });
      if (res.data?.success) {
        const msg = res.data.message || 'SMTP test succeeded!';
        setNotice(msg);
        toast.success(msg, 'SMTP Verified');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'SMTP connection failed';
      setError(msg);
      toast.error(msg, 'SMTP Test');
    } finally {
      setTesting(false);
    }
  };

  const handleCreateApiKey = async (e) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await integrationService.createApiKey(newKeyName.trim());
      if (res.data?.success) {
        setRevealedKey(res.data.data?.plainTextKey || '');
        setNewKeyName('');
        setNotice('API key generated. Store it safely — it is only displayed once.');
        await loadData();
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to generate API key');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeKey = async (keyId, name) => {
    if (!window.confirm(`Revoke API key "${name}"? Any integration using it will stop working immediately.`)) return;
    setError('');
    try {
      await integrationService.revokeApiKey(keyId);
      setNotice(`API key "${name}" revoked.`);
      await loadData();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to revoke API key');
    }
  };

  const handleExportWorkspace = async () => {
    setExporting(true);
    setError('');
    try {
      const res = await integrationService.exportWorkspace();
      const blob = new Blob([res.data], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `workspace-backup-${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      setNotice('Workspace data export downloaded.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to export workspace data');
    } finally {
      setExporting(false);
    }
  };

  const copyText = (value, label) => {
    if (!value) return;
    navigator.clipboard.writeText(value);
    const msg = `${label} copied to clipboard.`;
    setNotice(msg);
    toast.success(msg, 'Copied');
  };

  if (loading) {
    return (
      <div className="intg-loading">
        <Loader />
      </div>
    );
  }

  return (
    <div className="intg-page">
      <div className="intg-header">
        <div>
          <span className="intg-kicker">WORKSPACE INTEGRATIONS</span>
          <h1>Custom SMTP, Developer API Keys &amp; Backups</h1>
          <p>
            Send client emails from your own domain SMTP, connect landing pages/ERPs via API keys, or export your full workspace backup.
          </p>
        </div>
      </div>

      {notice && (
        <div className="intg-alert success">
          <FiCheckCircle />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="intg-alert error">
          <FiAlertCircle />
          <span>{error}</span>
        </div>
      )}

      <div className="intg-tabs">
        <button
          type="button"
          className={`intg-tab ${activeTab === 'smtp' ? 'active' : ''}`}
          onClick={() => setActiveTab('smtp')}
        >
          <FiMail /> Custom Email SMTP
        </button>
        <button
          type="button"
          className={`intg-tab ${activeTab === 'api' ? 'active' : ''}`}
          onClick={() => setActiveTab('api')}
        >
          <FiKey /> API Keys &amp; Lead Webhook ({apiKeys.length})
        </button>
        <button
          type="button"
          className={`intg-tab ${activeTab === 'export' ? 'active' : ''}`}
          onClick={() => setActiveTab('export')}
        >
          <FiDatabase /> Data Backup Export
        </button>
      </div>

      {activeTab === 'smtp' && (
        <div className="intg-card">
          <div className="intg-card-head">
            <h3>Tenant Outgoing Mail Server (SMTP)</h3>
            <label className="intg-toggle-label">
              <input
                type="checkbox"
                checked={smtpForm.enabled}
                onChange={(e) => setSmtpForm({ ...smtpForm, enabled: e.target.checked })}
              />
              <span>Enable Custom Workspace SMTP</span>
            </label>
          </div>

          <form onSubmit={handleSaveSmtp} className="intg-form">
            <div className="intg-grid-two">
              <div className="intg-field">
                <label>SMTP Host *</label>
                <input
                  type="text"
                  placeholder="smtp.hostinger.com or smtp.gmail.com"
                  value={smtpForm.host}
                  onChange={(e) => setSmtpForm({ ...smtpForm, host: e.target.value })}
                />
              </div>
              <div className="intg-grid-two">
                <div className="intg-field">
                  <label>SMTP Port</label>
                  <input
                    type="number"
                    value={smtpForm.port}
                    onChange={(e) => setSmtpForm({ ...smtpForm, port: Number(e.target.value) || 587 })}
                  />
                </div>
                <div className="intg-field" style={{ justifyContent: 'flex-end' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', marginBottom: '10px' }}>
                    <input
                      type="checkbox"
                      checked={smtpForm.secure}
                      onChange={(e) => setSmtpForm({ ...smtpForm, secure: e.target.checked })}
                    />
                    Use SSL/TLS (Port 465)
                  </label>
                </div>
              </div>
            </div>

            <div className="intg-grid-two">
              <div className="intg-field">
                <label>SMTP Username / Email *</label>
                <input
                  type="text"
                  placeholder="sales@yourcompany.com"
                  value={smtpForm.user}
                  onChange={(e) => setSmtpForm({ ...smtpForm, user: e.target.value })}
                />
              </div>
              <div className="intg-field">
                <label>SMTP Password / App Password</label>
                <input
                  type="password"
                  placeholder={smtpForm.hasPassword ? 'Saved securely (enter to replace)' : 'Enter SMTP password'}
                  value={smtpForm.password}
                  onChange={(e) => setSmtpForm({ ...smtpForm, password: e.target.value })}
                />
              </div>
            </div>

            <div className="intg-grid-two">
              <div className="intg-field">
                <label>Sender Display Name</label>
                <input
                  type="text"
                  placeholder="Your Company Sales"
                  value={smtpForm.fromName}
                  onChange={(e) => setSmtpForm({ ...smtpForm, fromName: e.target.value })}
                />
              </div>
              <div className="intg-field">
                <label>From Email Address</label>
                <input
                  type="email"
                  placeholder="noreply@yourcompany.com"
                  value={smtpForm.fromEmail}
                  onChange={(e) => setSmtpForm({ ...smtpForm, fromEmail: e.target.value })}
                />
              </div>
            </div>

            <div className="intg-test-box">
              <input
                type="email"
                placeholder="Optional: send test email to address..."
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleTestSmtp}
                disabled={testing}
              >
                <FiSend /> {testing ? 'Testing...' : 'Verify & Send Test'}
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save SMTP Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === 'api' && (
        <div className="intg-stack">
          <div className="intg-card">
            <div className="intg-card-head">
              <div>
                <h3>Workspace API Keys</h3>
                <p>Use keys in custom forms, websites, Zapier, or external software to push leads straight into your CRM.</p>
              </div>
            </div>

            {revealedKey && (
              <div className="intg-secret-box">
                <div>
                  <strong>Copy your new API Key (shown only once):</strong>
                  <code>{revealedKey}</code>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => copyText(revealedKey, 'API Key')}
                >
                  <FiCopy /> Copy Secret Key
                </button>
              </div>
            )}

            <form onSubmit={handleCreateApiKey} className="intg-key-create">
              <input
                type="text"
                required
                placeholder="Key name (e.g. Website Landing Page, Meta Zapier Bridge)"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={saving}>
                <FiPlus /> Generate API Key
              </button>
            </form>

            <div className="intg-keys-table-wrap">
              <table className="intg-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Key Prefix</th>
                    <th>Scopes</th>
                    <th>Last Used</th>
                    <th>Revoke</th>
                  </tr>
                </thead>
                <tbody>
                  {apiKeys.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', color: '#64748b', padding: '24px' }}>
                        No API keys created yet. Generate one above to connect external apps.
                      </td>
                    </tr>
                  ) : (
                    apiKeys.map((k) => (
                      <tr key={k._id}>
                        <td style={{ fontWeight: 600 }}>{k.name}</td>
                        <td><code>{k.keyPrefix}...</code></td>
                        <td>{(k.scopes || []).join(', ')}</td>
                        <td>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString('en-IN') : 'Never'}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            style={{ color: '#dc2626' }}
                            onClick={() => handleRevokeKey(k._id, k.name)}
                          >
                            <FiTrash2 /> Revoke
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="intg-card">
            <div className="intg-card-head">
              <h3>Developer Webhook Snippet (POST Lead Intake)</h3>
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={() => copyText(webhookEndpoint, 'Webhook URL')}
              >
                <FiCopy /> Copy Endpoint URL
              </button>
            </div>
            <pre className="intg-code-block">{`curl -X POST "${webhookEndpoint}" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: rk_live_YOUR_SECRET_KEY" \\
  -d '{
    "name": "Amit Patel",
    "phone": "+91 98XXXXXXXX",
    "email": "amit@example.com",
    "company": "Patel Builders",
    "source": "website",
    "notes": "Interested in 3BHK brochure"
  }'`}</pre>
          </div>
        </div>
      )}

      {activeTab === 'export' && (
        <div className="intg-card">
          <div className="intg-card-head">
            <div>
              <h3>Full Workspace Data Backup &amp; Portability</h3>
              <p>
                Download a complete, tenant-scoped JSON archive of your company profile, employees, leads, contacts, clients, deals, follow-ups, quotations, and invoices.
              </p>
            </div>
          </div>

          <div className="intg-export-box">
            <div className="intg-export-info">
              <FiShield size={22} color="#4f46e5" />
              <div>
                <strong>100% Tenant-Isolated Export</strong>
                <p>Strictly exports records belonging to your workspace without exposing passwords or other tenants&apos; data.</p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleExportWorkspace}
              disabled={exporting}
            >
              <FiDownload /> {exporting ? 'Preparing Backup...' : 'Download Workspace Backup (.JSON)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default IntegrationsSettings;
