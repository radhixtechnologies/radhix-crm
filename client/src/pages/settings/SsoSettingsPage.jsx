import { useCallback, useEffect, useState } from 'react';
import { FiKey, FiSave, FiSmartphone, FiShield, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

export default function SsoSettingsPage() {
  const [form, setForm] = useState({ enabled: false, provider: 'google', allowedDomain: '', clientId: '', enforceSso: false });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/saas-billing/sso');
      if (res.data?.data) setForm((prev) => ({ ...prev, ...res.data.data }));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load SSO settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/saas-billing/sso', form);
      toast.success(res.data?.message || 'SSO settings saved!');
      if (res.data?.data) setForm((prev) => ({ ...prev, ...res.data.data }));
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update SSO settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Enterprise SSO &amp; Mobile App Readiness</h1>
          <p className="pro-hero-sub">Configure Google Workspace, Microsoft Entra ID or SAML 2.0 SSO and check mobile packaging steps.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
        <form className="pro-card" onSubmit={handleSave} style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}><FiKey /> Single Sign-On Configuration</h2>
          {loading ? (
            <div className="pro-empty">Loading SSO config...</div>
          ) : (
            <>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} />
                <strong>Enable SSO configuration for this workspace</strong>
              </label>
              <label>Identity Provider
                <select className="pro-input" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
                  <option value="google">Google Workspace (OAuth 2.0 / OIDC)</option>
                  <option value="microsoft">Microsoft Entra ID (Azure AD)</option>
                  <option value="saml">Custom SAML 2.0 (Okta / OneLogin)</option>
                </select>
              </label>
              <label>Allowed Email Domain
                <input className="pro-input" value={form.allowedDomain} onChange={(e) => setForm({ ...form, allowedDomain: e.target.value })} placeholder="yourcompany.com" />
              </label>
              <label>OAuth Client ID / Entity ID
                <input className="pro-input" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} placeholder="e.g. 123456-abc.apps.googleusercontent.com" />
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
                <input type="checkbox" checked={form.enforceSso} onChange={(e) => setForm({ ...form, enforceSso: e.target.checked })} />
                <span>Require SSO-only login once OAuth callback credentials are live</span>
              </label>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>
                <FiSave /> {saving ? 'Saving...' : 'Save SSO Config'}
              </button>
            </>
          )}
        </form>

        <div style={{ display: 'grid', gap: 16, alignContent: 'start' }}>
          <div className="pro-card">
            <h2 style={{ margin: '0 0 10px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}><FiShield /> Activation Checklist (External Infra)</h2>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
              <li>Create OAuth 2.0 Client ID + Secret in Google Cloud / Azure Portal and add them as server environment secrets (never in frontend code).</li>
              <li>Redirect URI to whitelist: <code>https://crm.radhix.com/api/auth/sso/callback</code></li>
              <li>Custom domain SSL requires adding the CNAME + TXT DNS records in Cloudflare/Hostinger.</li>
              <li><strong>Note:</strong> Saving this config stores workspace preferences safely; live SSO token exchange requires provider client secrets &amp; server callback activation.</li>
            </ul>
          </div>

          <div className="pro-card">
            <h2 style={{ margin: '0 0 10px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}><FiSmartphone /> Android &amp; iOS Mobile App</h2>
            <p style={{ margin: 0, fontSize: 13, lineHeight: 1.7 }}>
              Your CRM already works as an installable PWA (Add to Home Screen on Android Chrome / iOS Safari). To ship native Play Store / App Store binaries, wrap the built <code>client/dist</code> bundle using Capacitor (<code>@capacitor/cli</code> + Android Studio / Xcode signing keys).
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
