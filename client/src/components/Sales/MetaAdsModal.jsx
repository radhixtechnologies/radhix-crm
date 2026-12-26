import React, { useState, useEffect } from 'react';
import { FaFacebook, FaInstagram } from 'react-icons/fa';
import {
  FiCopy,
  FiCheck,
  FiExternalLink,
  FiX,
  FiSend,
  FiZap,
  FiInfo,
  FiSliders,
  FiBookOpen,
  FiShield,
  FiActivity,
  FiRefreshCw
} from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { SERVER_ORIGIN } from '../../services/api';
import { triggerConfetti } from '../../utils/confetti';
import './MetaAdsModal.css';

const MetaAdsModal = ({ isOpen, onClose, onLeadCreated }) => {
  const [activeTab, setActiveTab] = useState('webhook'); // 'webhook' | 'diagnostics' | 'test' | 'guide'
  const [config, setConfig] = useState({
    webhookUrl: `${SERVER_ORIGIN}/api/webhooks/meta`,
    verifyToken: '',
    hasVerifyToken: false,
    hasSecret: false,
    hasToken: false,
    hasCompanyId: false,
    companyCount: 0,
    resolvedCompanyName: '',
    pageId: null,
    recentLogs: [],
    missing: [],
    activeStatus: 'loading',
  });
  const [diag, setDiag] = useState(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [copiedField, setCopiedField] = useState(null);
  const [sendingTest, setSendingTest] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // Form state for test lead simulator
  const [testForm, setTestForm] = useState({
    name: 'Pooja Verma',
    email: 'pooja.meta@example.com',
    phone: '+91 98111 22334',
    campaignName: 'High Intent Home Buyers 2026',
    adName: 'Instagram Stories - Exclusive Walkthrough',
    platform: 'ig',
    company: 'Verma Interior Design',
    industry: 'Real Estate',
  });

  useEffect(() => {
    if (isOpen) {
      loadMetaConfig();
      setTestResult(null);
    }
  }, [isOpen]);

  const loadMetaConfig = async () => {
    try {
      const res = await salesService.getMetaConfig();
      if (res.data?.success && res.data?.data) {
        setConfig(prev => ({
          ...prev,
          ...res.data.data
        }));
      } else {
        setConfig(prev => ({ ...prev, activeStatus: 'error' }));
      }
    } catch (err) {
      console.warn('Could not load dynamic Meta config:', err.message);
      setConfig(prev => ({ ...prev, activeStatus: 'error' }));
    }
  };

  if (!isOpen) return null;

  const handleCopy = (text, fieldName) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2200);
  };

  const handleRunDiagnostics = async () => {
    setDiagLoading(true);
    setDiag(null);
    try {
      const res = await salesService.getMetaDiagnostics();
      if (res.data?.success) setDiag(res.data.data);
    } catch (err) {
      setDiag({ issues: [err.response?.data?.message || err.message || 'Diagnostics request failed'], forms: [], recentLogs: [] });
    } finally {
      setDiagLoading(false);
    }
  };

  const handleSyncMissedLeads = async () => {
    setSyncingNow(true);
    setSyncResult(null);
    try {
      const res = await salesService.syncMetaLeadsNow();
      setSyncResult({ success: Boolean(res.data?.success), message: res.data?.message || 'Sync completed.', data: res.data?.data });
      if (res.data?.data?.imported > 0 && onLeadCreated) onLeadCreated();
      loadMetaConfig();
    } catch (err) {
      setSyncResult({ success: false, message: err.response?.data?.message || err.message || 'Sync failed.' });
    } finally {
      setSyncingNow(false);
    }
  };

  const handleSendTestLead = async (e) => {
    e.preventDefault();
    setSendingTest(true);
    setTestResult(null);

    try {
      const res = await salesService.sendMetaTestLead(testForm);
      if (res.data?.success) {
        setTestResult({
          success: true,
          lead: res.data.data,
          message: 'Lead simulated successfully! Ingested into CRM with Meta attribution.'
        });
        triggerConfetti({ particleCount: 80, duration: 2500 });
        if (onLeadCreated) onLeadCreated();
      } else {
        setTestResult({
          success: false,
          message: res.data?.message || 'Failed to simulate Meta lead'
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: err.response?.data?.message || err.message || 'Network error simulating Meta lead'
      });
    } finally {
      setSendingTest(false);
    }
  };

  return (
    <div className="meta-modal-backdrop" onClick={onClose}>
      <div className="meta-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="meta-modal-header">
          <div className="meta-header-left">
            <div className="meta-brand-icons">
              <div className="meta-icon-badge meta-icon-fb">
                <FaFacebook />
              </div>
              <div className="meta-icon-badge meta-icon-ig">
                <FaInstagram />
              </div>
            </div>
            <div>
              <div className="meta-header-title">
                Meta Ads Lead Sync
                <span
                  className="meta-ready-badge"
                  style={
                    config.activeStatus === 'ready'
                      ? undefined
                      : {
                          background: 'rgba(245, 158, 11, 0.16)',
                          color: '#b45309',
                          borderColor: 'rgba(245, 158, 11, 0.35)',
                        }
                  }
                >
                  <span
                    className="meta-dot"
                    style={config.activeStatus === 'ready' ? undefined : { background: '#f59e0b' }}
                  ></span>
                  {config.activeStatus === 'ready'
                    ? 'Ready'
                    : config.activeStatus === 'loading'
                    ? 'Checking...'
                    : 'Setup Needed'}
                </span>
              </div>
              <p className="meta-header-subtitle">
                Capture instant form leads from Facebook & Instagram Ads in real time
              </p>
            </div>
          </div>
          <button className="meta-close-btn" onClick={onClose} title="Close">
            <FiX />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="meta-nav-tabs">
          <button
            className={`meta-tab-btn ${activeTab === 'webhook' ? 'active' : ''}`}
            onClick={() => setActiveTab('webhook')}
          >
            <FiShield /> Webhook Credentials
          </button>
          <button
            className={`meta-tab-btn ${activeTab === 'diagnostics' ? 'active' : ''}`}
            onClick={() => setActiveTab('diagnostics')}
          >
            <FiActivity /> Diagnostics &amp; Sync
          </button>
          <button
            className={`meta-tab-btn ${activeTab === 'test' ? 'active' : ''}`}
            onClick={() => setActiveTab('test')}
          >
            <FiZap /> Send Test Lead
          </button>
          <button
            className={`meta-tab-btn ${activeTab === 'guide' ? 'active' : ''}`}
            onClick={() => setActiveTab('guide')}
          >
            <FiBookOpen /> Setup Guide
          </button>
        </div>

        {/* Body Content */}
        <div className="meta-modal-body">
          {/* TAB 1: WEBHOOK CREDENTIALS */}
          {activeTab === 'webhook' && (
            <div>
              {config.activeStatus === 'missing_env' && Array.isArray(config.missing) && config.missing.length > 0 && (
                <div
                  className="meta-info-banner"
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    borderColor: 'rgba(239, 68, 68, 0.3)',
                    color: '#991b1b',
                    marginBottom: '14px',
                  }}
                >
                  <FiInfo style={{ fontSize: '20px', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Missing Server Env Vars:</strong> Set <code>{config.missing.join(', ')}</code> in your backend hosting panel (<code>api.radhix.com</code>) so live Facebook/Instagram form leads can be verified and fetched via Graph API.
                  </div>
                </div>
              )}

              <div className="meta-field-group">
                <div className="meta-field-label">
                  <span>Meta Webhook Callback URL</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>Paste in Meta Developer Dashboard</span>
                </div>
                <div className="meta-copy-box">
                  <input
                    type="text"
                    readOnly
                    value={config.webhookUrl}
                    className="meta-copy-input"
                  />
                  <button
                    className={`meta-copy-btn ${copiedField === 'url' ? 'copied' : ''}`}
                    onClick={() => handleCopy(config.webhookUrl, 'url')}
                  >
                    {copiedField === 'url' ? <><FiCheck /> Copied</> : <><FiCopy /> Copy URL</>}
                  </button>
                </div>
              </div>

              <div className="meta-field-group">
                <div className="meta-field-label">
                  <span>Verify Token (hub.verify_token)</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>Used by Meta to handshake</span>
                </div>
                <div className="meta-copy-box">
                  <input
                    type="text"
                    readOnly
                    value={config.verifyToken}
                    className="meta-copy-input"
                  />
                  <button
                    className={`meta-copy-btn ${copiedField === 'token' ? 'copied' : ''}`}
                    onClick={() => handleCopy(config.verifyToken, 'token')}
                  >
                    {copiedField === 'token' ? <><FiCheck /> Copied</> : <><FiCopy /> Copy Token</>}
                  </button>
                </div>
              </div>

              <div className="meta-field-group">
                <div className="meta-field-label">
                  <span>Subscribed Webhook Field</span>
                </div>
                <div className="meta-copy-box" style={{ background: '#f1f5f9' }}>
                  <input
                    type="text"
                    readOnly
                    value="leadgen (Page Object)"
                    className="meta-copy-input"
                    style={{ fontWeight: 600, color: '#1e293b' }}
                  />
                </div>
              </div>

              {config.companyCount > 1 && !config.hasCompanyId && (
                <div
                  className="meta-info-banner"
                  style={{
                    background: 'rgba(245, 158, 11, 0.1)',
                    borderColor: 'rgba(245, 158, 11, 0.35)',
                    color: '#92400e',
                    marginBottom: '14px',
                  }}
                >
                  <FiInfo style={{ fontSize: '20px', flexShrink: 0, marginTop: '2px' }} />
                  <div>
                    <strong>Multi-Tenant Note:</strong> <code>META_COMPANY_ID</code> is not set, so incoming Meta leads route to the oldest company (<strong>{config.resolvedCompanyName || 'first company'}</strong>). Set <code>META_COMPANY_ID</code> on the server to target a specific workspace.
                  </div>
                </div>
              )}

              <div className="meta-info-banner">
                <FiInfo style={{ fontSize: '20px', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Production HTTPS Notice:</strong> Meta Graph API requires public HTTPS endpoints to deliver production webhooks. When deploying or testing locally, map this URL using ngrok or deploy to your cloud domain with SSL.
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE DIAGNOSTICS & PULL SYNC */}
          {activeTab === 'diagnostics' && (
            <div style={{ display: 'grid', gap: '14px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button
                  type="button"
                  className="meta-submit-btn"
                  style={{ flex: '1 1 180px', marginTop: 0 }}
                  disabled={diagLoading}
                  onClick={handleRunDiagnostics}
                >
                  <FiActivity /> {diagLoading ? 'Checking Graph API...' : 'Run Live Diagnostics'}
                </button>
                <button
                  type="button"
                  className="meta-submit-btn"
                  style={{ flex: '1 1 180px', marginTop: 0, background: 'linear-gradient(135deg,#059669,#10b981)' }}
                  disabled={syncingNow}
                  onClick={handleSyncMissedLeads}
                >
                  <FiRefreshCw /> {syncingNow ? 'Pulling Leads...' : 'Sync Missed Leads Now'}
                </button>
              </div>

              {syncResult && (
                <div
                  className="meta-success-card"
                  style={{
                    background: syncResult.success ? '#ecfdf5' : '#fef2f2',
                    borderColor: syncResult.success ? '#6ee7b7' : '#fca5a5',
                    color: syncResult.success ? '#065f46' : '#991b1b',
                  }}
                >
                  <div>
                    <strong>{syncResult.success ? 'Sync Complete:' : 'Sync Error:'}</strong> {syncResult.message}
                    {Array.isArray(syncResult.data?.errors) && syncResult.data.errors.length > 0 && (
                      <div style={{ fontSize: '12px', marginTop: '6px' }}>{syncResult.data.errors.join(' | ')}</div>
                    )}
                  </div>
                </div>
              )}

              {diag && (
                <div style={{ border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px', fontSize: '13px', display: 'grid', gap: '10px' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontWeight: 600 }}>
                    <span>Token Valid: {diag.tokenValid ? `Yes (${diag.tokenIdentity?.name || diag.tokenIdentity?.id})` : 'No'}</span>
                    <span>•</span>
                    <span>App Secret: {diag.hasSecret ? 'Set' : 'MISSING'}</span>
                    <span>•</span>
                    <span>leadgen Subscribed: {diag.subscribedToLeadgen ? 'Yes' : 'No'}</span>
                    <span>•</span>
                    <span>Forms Found: {(diag.forms || []).length}</span>
                  </div>
                  {(diag.issues || []).length > 0 ? (
                    <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', padding: '10px 12px', color: '#991b1b' }}>
                      <strong>Issues Found:</strong>
                      <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                        {diag.issues.map((issue, idx) => <li key={idx}>{issue}</li>)}
                      </ul>
                    </div>
                  ) : (
                    <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '10px 12px', color: '#065f46' }}>
                      All checks passed! Token, App Secret, Page subscription &amp; leadgen_forms look healthy.
                    </div>
                  )}
                  {(diag.forms || []).length > 0 && (
                    <div>
                      <strong>Instant Forms on Page:</strong>
                      <ul style={{ margin: '6px 0 0', paddingLeft: '18px' }}>
                        {diag.forms.map((f) => (
                          <li key={f.id}>{f.name} — <code>{f.id}</code> ({f.status}, {f.leads_count ?? 0} leads)</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="meta-field-label" style={{ marginBottom: '6px' }}>
                  <span>Recent Meta Webhook Logs ({(diag?.recentLogs || config.recentLogs || []).length})</span>
                </div>
                {(diag?.recentLogs || config.recentLogs || []).length === 0 ? (
                  <div style={{ padding: '14px', borderRadius: '10px', background: '#f8fafc', border: '1px dashed #cbd5e1', fontSize: '12.5px', color: '#64748b' }}>
                    No Meta webhook calls logged yet. (If live ads are submitting forms, verify Callback URL is set to your public HTTPS backend URL and the Page is subscribed to <code>leadgen</code>.)
                  </div>
                ) : (
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'grid', gap: '6px' }}>
                    {(diag?.recentLogs || config.recentLogs || []).map((log) => (
                      <div key={log._id} style={{ padding: '9px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '12px', background: log.status === 'failed' ? '#fef2f2' : '#f8fafc' }}>
                        <strong>[{log.status.toUpperCase()} {log.statusCode}]</strong> {log.payloadSummary}
                        {log.errorMessage ? <div style={{ color: '#b91c1c', marginTop: '3px' }}>{log.errorMessage}</div> : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: TEST LEAD SIMULATOR */}
          {activeTab === 'test' && (
            <div>
              <p style={{ fontSize: '13px', color: '#64748b', marginTop: 0, marginBottom: '16px' }}>
                Simulate an incoming Meta Instant Form lead to test your CRM attribution, auto-scoring, and lead workflows instantly.
              </p>

              <form onSubmit={handleSendTestLead}>
                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Prospect Name</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.name}
                      onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">Phone Number</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.phone}
                      onChange={(e) => setTestForm({ ...testForm, phone: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Email Address</label>
                    <input
                      type="email"
                      className="meta-form-control"
                      value={testForm.email}
                      onChange={(e) => setTestForm({ ...testForm, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">Company / Organization</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.company}
                      onChange={(e) => setTestForm({ ...testForm, company: e.target.value })}
                    />
                  </div>
                </div>

                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Ad Campaign Name</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.campaignName}
                      onChange={(e) => setTestForm({ ...testForm, campaignName: e.target.value })}
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">Ad Creative Title</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.adName}
                      onChange={(e) => setTestForm({ ...testForm, adName: e.target.value })}
                    />
                  </div>
                </div>

                <div className="meta-form-group" style={{ marginBottom: '16px' }}>
                  <label className="meta-form-label">Platform Origin</label>
                  <div className="meta-platform-selector">
                    <div
                      className={`meta-platform-option ${testForm.platform === 'fb' ? 'selected-fb' : ''}`}
                      onClick={() => setTestForm({ ...testForm, platform: 'fb' })}
                    >
                      <FaFacebook style={{ color: '#1877f2', fontSize: '18px' }} />
                      <span>Facebook Feed / Story</span>
                    </div>
                    <div
                      className={`meta-platform-option ${testForm.platform === 'ig' ? 'selected-ig' : ''}`}
                      onClick={() => setTestForm({ ...testForm, platform: 'ig' })}
                    >
                      <FaInstagram style={{ color: '#e1306c', fontSize: '18px' }} />
                      <span>Instagram Reels / Explore</span>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="meta-submit-btn"
                  disabled={sendingTest}
                >
                  {sendingTest ? (
                    <>Processing Ingestion...</>
                  ) : (
                    <>
                      <FiSend /> Fire Simulated Meta Lead
                    </>
                  )}
                </button>
              </form>

              {testResult && (
                <div
                  className="meta-success-card"
                  style={{
                    background: testResult.success ? '#ecfdf5' : '#fef2f2',
                    borderColor: testResult.success ? '#6ee7b7' : '#fca5a5',
                    color: testResult.success ? '#065f46' : '#991b1b',
                  }}
                >
                  <div>
                    <strong>{testResult.success ? 'Success!' : 'Simulation Failed:'}</strong>{' '}
                    {testResult.message}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: STEP-BY-STEP SETUP GUIDE */}
          {activeTab === 'guide' && (
            <div className="meta-guide-list">
              <div className="meta-guide-step">
                <div className="meta-step-number">1</div>
                <div className="meta-step-content">
                  <h4 className="meta-step-title">Create or Open Meta for Developers App</h4>
                  <p className="meta-step-desc">
                    Go to <strong>developers.facebook.com</strong>, create a 'Business' type App or select your existing CRM app.
                  </p>
                </div>
              </div>

              <div className="meta-guide-step">
                <div className="meta-step-number">2</div>
                <div className="meta-step-content">
                  <h4 className="meta-step-title">Configure Webhooks Product</h4>
                  <p className="meta-step-desc">
                    Add the <strong>Webhooks</strong> product, choose the <strong>Page</strong> object, and click 'Subscribe to this object'.
                  </p>
                </div>
              </div>

              <div className="meta-guide-step">
                <div className="meta-step-number">3</div>
                <div className="meta-step-content">
                  <h4 className="meta-step-title">Paste Callback URL & Verify Token</h4>
                  <p className="meta-step-desc">
                    Paste the Callback URL and Verify Token from the first tab. Click 'Verify and save'.
                  </p>
                </div>
              </div>

              <div className="meta-guide-step">
                <div className="meta-step-number">4</div>
                <div className="meta-step-content">
                  <h4 className="meta-step-title">Subscribe to 'leadgen' and Test</h4>
                  <p className="meta-step-desc">
                    Subscribe your Facebook Page to the <strong>leadgen</strong> field. Use Meta's Lead Ads Testing Tool to test live forms!
                  </p>
                </div>
              </div>

              <div style={{ textAlign: 'center', marginTop: '12px' }}>
                <a
                  href="https://developers.facebook.com/tools/lead-ads-testing"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    fontSize: '13px',
                    color: '#1877f2',
                    fontWeight: 600,
                    textDecoration: 'none'
                  }}
                >
                  Open Meta Lead Ads Testing Tool <FiExternalLink />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MetaAdsModal;
