import { useCallback, useEffect, useState } from 'react';
import {
  FiBookOpen,
  FiCheck,
  FiCopy,
  FiInfo,
  FiKey,
  FiPhoneCall,
  FiSend,
  FiShield,
  FiUpload,
  FiX,
  FiZap,
} from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import { triggerConfetti } from '../../utils/confetti';
import './MetaAdsModal.css';

const JustdialSyncModal = ({ isOpen, onClose, onLeadCreated, onOpenImport }) => {
  const [activeTab, setActiveTab] = useState('webhook'); // 'webhook' | 'test' | 'guide'
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [savingSecret, setSavingSecret] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [copiedField, setCopiedField] = useState(null);
  const [testResult, setTestResult] = useState(null);

  const fallbackUrl = `${window.location.protocol}//${window.location.hostname}:5000/api/webhooks/leads/justdial`;
  const [config, setConfig] = useState({
    webhookUrl: fallbackUrl,
    hasWebhookSecret: false,
    webhookSecretMasked: '',
    roundRobinEnabled: false,
    duplicateGuardEnabled: true,
  });

  const [testForm, setTestForm] = useState({
    leadid: `JD-${Math.floor(100000 + Math.random() * 900000)}`,
    prefix: 'Mr.',
    name: 'Ramesh Verma',
    mobile: '+91 98112 33445',
    email: 'ramesh.justdial@example.com',
    category: 'Real Estate Agents',
    area: 'Andheri West',
    city: 'Mumbai',
    pincode: '400053',
    company: 'Verma Enterprises',
  });

  const loadConfig = useCallback(async () => {
    try {
      setLoadingConfig(true);
      const res = await growthService.getRoutingConfig();
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setConfig({
          webhookUrl: d.webhookUrls?.justdial || fallbackUrl,
          hasWebhookSecret: Boolean(d.hasWebhookSecret),
          webhookSecretMasked: d.webhookSecretMasked || '',
          roundRobinEnabled: Boolean(d.roundRobinEnabled),
          duplicateGuardEnabled: d.duplicateGuardEnabled !== false,
        });
      }
    } catch (err) {
      console.warn('Could not load Justdial routing config:', err.message);
    } finally {
      setLoadingConfig(false);
    }
  }, [fallbackUrl]);

  useEffect(() => {
    if (isOpen) {
      loadConfig();
      setTestResult(null);
    }
  }, [isOpen, loadConfig]);

  if (!isOpen) return null;

  const textVerifyUrl = config.webhookUrl.includes('?')
    ? `${config.webhookUrl}&format=text`
    : `${config.webhookUrl}?format=text`;

  const handleCopy = (text, fieldName) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2200);
  };

  const handleGenerateAndSaveSecret = async () => {
    const newSecret = `jd_${Math.random().toString(36).slice(2, 10)}${Math.random().toString(36).slice(2, 6)}`;
    try {
      setSavingSecret(true);
      const res = await growthService.updateRoutingConfig({ externalWebhookSecret: newSecret });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        setConfig((prev) => ({
          ...prev,
          webhookUrl: d.webhookUrls?.justdial || prev.webhookUrl,
          hasWebhookSecret: true,
          webhookSecretMasked: d.webhookSecretMasked || '',
        }));
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate webhook secret');
    } finally {
      setSavingSecret(false);
    }
  };

  const handleSendTestLead = async (e) => {
    e.preventDefault();
    setSendingTest(true);
    setTestResult(null);
    try {
      const payload = {
        provider: 'justdial',
        leadid: testForm.leadid,
        leadtype: 'Call',
        prefix: testForm.prefix,
        name: testForm.name,
        mobile: testForm.mobile,
        phone: testForm.mobile,
        email: testForm.email,
        category: testForm.category,
        area: testForm.area,
        city: testForm.city,
        pincode: testForm.pincode,
        company: testForm.company,
        message: `Justdial inquiry for ${testForm.category} (${testForm.area}, ${testForm.city})`,
      };
      const res = await growthService.testRoutingWebhook(payload);
      if (res.data?.success) {
        setTestResult({
          success: true,
          message: res.data.message || 'Justdial test lead synced into CRM!',
        });
        triggerConfetti({ particleCount: 70, duration: 2200 });
        if (onLeadCreated) onLeadCreated();
      } else {
        setTestResult({
          success: false,
          message: res.data?.message || 'Failed to simulate Justdial lead',
        });
      }
    } catch (err) {
      setTestResult({
        success: false,
        message: err.response?.data?.message || err.message || 'Failed to simulate Justdial lead',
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
              <div
                className="meta-icon-badge"
                style={{
                  background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                  color: '#ffffff',
                  fontWeight: 800,
                  fontSize: '14px',
                }}
              >
                JD
              </div>
            </div>
            <div>
              <div className="meta-header-title">
                Justdial Lead Sync
                <span className="meta-ready-badge">
                  <span className="meta-dot"></span> Ready
                </span>
              </div>
              <p className="meta-header-subtitle">
                Auto-fetch Justdial inquiries (HTTP GET &amp; POST) or upload Justdial CSV sheets
              </p>
            </div>
          </div>
          <button className="meta-close-btn" onClick={onClose} title="Close">
            <FiX />
          </button>
        </div>

        {/* Tabs */}
        <div className="meta-nav-tabs">
          <button
            className={`meta-tab-btn ${activeTab === 'webhook' ? 'active' : ''}`}
            onClick={() => setActiveTab('webhook')}
          >
            <FiShield /> Webhook Credentials
          </button>
          <button
            className={`meta-tab-btn ${activeTab === 'test' ? 'active' : ''}`}
            onClick={() => setActiveTab('test')}
          >
            <FiZap /> Test Justdial Lead
          </button>
          <button
            className={`meta-tab-btn ${activeTab === 'guide' ? 'active' : ''}`}
            onClick={() => setActiveTab('guide')}
          >
            <FiBookOpen /> Setup Guide
          </button>
        </div>

        {/* Body */}
        <div className="meta-modal-body">
          {activeTab === 'webhook' && (
            <div>
              <div className="meta-field-group">
                <div className="meta-field-label">
                  <span>Justdial Webhook Push URL (GET &amp; POST)</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                    {loadingConfig ? 'Refreshing...' : 'Give this URL to Justdial / Seller Panel'}
                  </span>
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
                  <span>Plain-Text &quot;RECEIVED&quot; URL (If Justdial asks for RECEIVED text)</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>Returns HTTP 200 RECEIVED</span>
                </div>
                <div className="meta-copy-box">
                  <input
                    type="text"
                    readOnly
                    value={textVerifyUrl}
                    className="meta-copy-input"
                  />
                  <button
                    className={`meta-copy-btn ${copiedField === 'textUrl' ? 'copied' : ''}`}
                    onClick={() => handleCopy(textVerifyUrl, 'textUrl')}
                  >
                    {copiedField === 'textUrl' ? <><FiCheck /> Copied</> : <><FiCopy /> Copy URL</>}
                  </button>
                </div>
              </div>

              <div className="meta-field-group">
                <div className="meta-field-label">
                  <span>Webhook Security Secret</span>
                  <span style={{ fontSize: '11px', color: '#64748b' }}>
                    {config.hasWebhookSecret ? `Configured (${config.webhookSecretMasked || 'Secured'})` : 'Not set yet'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={handleGenerateAndSaveSecret}
                    disabled={savingSecret}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <FiKey /> {savingSecret ? 'Generating...' : config.hasWebhookSecret ? 'Regenerate Secret' : 'Generate Secret Token'}
                  </button>
                  {onOpenImport && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={() => {
                        onClose();
                        onOpenImport();
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <FiUpload /> Import Justdial CSV / Excel
                    </button>
                  )}
                </div>
              </div>

              <div className="meta-info-banner">
                <FiInfo style={{ fontSize: '20px', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Live Justdial Sync Status:</strong>{' '}
                  Round-Robin Auto-Assign: <strong>{config.roundRobinEnabled ? 'ON' : 'OFF'}</strong> &bull; Duplicate Guard:{' '}
                  <strong>{config.duplicateGuardEnabled ? 'ON' : 'OFF'}</strong>. For live Justdial pushes from Justdial servers, ensure your domain (`crm.radhix.com`) is publicly reachable over HTTPS.
                </div>
              </div>
            </div>
          )}

          {activeTab === 'test' && (
            <div>
              <p style={{ fontSize: '13px', color: '#64748b', marginTop: 0, marginBottom: '16px' }}>
                Test Justdial lead capture right now — this creates a lead with source <strong>Justdial</strong> and refreshes your Leads table.
              </p>

              <form onSubmit={handleSendTestLead}>
                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Buyer Name</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.name}
                      onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                      required
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">Mobile Number</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.mobile}
                      onChange={(e) => setTestForm({ ...testForm, mobile: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Email</label>
                    <input
                      type="email"
                      className="meta-form-control"
                      value={testForm.email}
                      onChange={(e) => setTestForm({ ...testForm, email: e.target.value })}
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">Justdial Category</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.category}
                      onChange={(e) => setTestForm({ ...testForm, category: e.target.value })}
                    />
                  </div>
                </div>

                <div className="meta-sim-grid">
                  <div className="meta-form-group">
                    <label className="meta-form-label">Area</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.area}
                      onChange={(e) => setTestForm({ ...testForm, area: e.target.value })}
                    />
                  </div>
                  <div className="meta-form-group">
                    <label className="meta-form-label">City</label>
                    <input
                      type="text"
                      className="meta-form-control"
                      value={testForm.city}
                      onChange={(e) => setTestForm({ ...testForm, city: e.target.value })}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" disabled={sendingTest} style={{ marginTop: '6px' }}>
                  <FiSend /> {sendingTest ? 'Syncing Test Lead...' : 'Simulate Justdial Lead'}
                </button>
              </form>

              {testResult && (
                <div
                  style={{
                    marginTop: '14px',
                    padding: '12px 14px',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: 500,
                    background: testResult.success ? '#dcfce7' : '#fee2e2',
                    color: testResult.success ? '#166534' : '#991b1b',
                  }}
                >
                  {testResult.message}
                </div>
              )}
            </div>
          )}

          {activeTab === 'guide' && (
            <div style={{ fontSize: '13.5px', color: '#334155', lineHeight: 1.7 }}>
              <h4 style={{ marginTop: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FiPhoneCall color="#d97706" /> Justdial Leads Kaise Connect Karein:
              </h4>
              <ol style={{ paddingLeft: '20px', margin: '8px 0 14px' }}>
                <li>
                  <strong>Webhook URL Copy Karein:</strong> Pehle tab se <em>Justdial Webhook Push URL</em> copy karein (agar secret nahi bana hai toh <em>Generate Secret Token</em> dabakar URL lock karein).
                </li>
                <li>
                  <strong>Justdial Account Manager / Seller Dashboard:</strong> Justdial team ko apna webhook URL bhejein aur CRM Lead Push API enable karwayein. Hamara CRM Justdial ke standard <code>GET</code> aur <code>POST</code> dono requests (<code>leadid</code>, <code>prefix</code>, <code>name</code>, <code>mobile</code>, <code>phone</code>, <code>email</code>, <code>area</code>, <code>city</code>, <code>category</code>, <code>pincode</code>) ko support karta hai.
                </li>
                <li>
                  <strong>Verification:</strong> Agar Justdial plain text response maange, toh <code>&amp;format=text</code> wala URL dein (HTTP 200 par exact <code>RECEIVED</code> return hota hai).
                </li>
                <li>
                  <strong>Purani Leads Import:</strong> Justdial se downloaded CSV/Excel file ko directly <strong>Import</strong> button se upload kar sakte hain.
                </li>
              </ol>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                Advanced Round-Robin aur SLA settings ke liye sidebar me <strong>Routing &amp; Portals</strong> bhi dekh sakte hain.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default JustdialSyncModal;
