import { useEffect, useState } from 'react';
import { FiCode, FiCopy, FiSave, FiMessageSquare, FiCheckCircle } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

export default function WebWidgetBuilder() {
  const [companyId, setCompanyId] = useState('');
  const [form, setForm] = useState({
    enabled: true,
    title: 'Chat with Us',
    greeting: 'Namaste! Share your details and our team will call you back shortly.',
    primaryColor: '#4f46e5',
    whatsappNumber: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/public/widget/settings/me')
      .then((res) => {
        if (res.data?.data) {
          setCompanyId(res.data.data.companyId || '');
          if (res.data.data.widgetSettings) setForm(res.data.data.widgetSettings);
        }
      })
      .catch(() => toast.error('Could not load widget configuration'));
  }, []);

  const apiOrigin = (() => {
    const base = api.defaults.baseURL || window.location.origin;
    try {
      return new URL(base, window.location.origin).origin;
    } catch {
      return window.location.origin;
    }
  })();

  const embedCode = companyId
    ? `<script src="${apiOrigin}/api/public/widget/widget.js" data-company-id="${companyId}" async></script>`
    : '<!-- Save configuration to generate snippet -->';

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/public/widget/settings/me', form);
      if (res.data?.widgetSettings) setForm(res.data.widgetSettings);
      toast.success('Web Widget settings saved!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiMessageSquare style={{ color: '#4f46e5' }} /> Website Chat &amp; Lead Bubble</h1>
          <p className="pro-hero-sub">Paste 1 script line into WordPress, Shopify, or React — leads land straight into CRM with live SSE popup.</p>
        </div>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Customize Bubble</h3>
          <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 700 }}>
              <input type="checkbox" checked={form.enabled} onChange={(e) => setForm((p) => ({ ...p, enabled: e.target.checked }))} />
              Enable Widget on External Websites
            </label>
            <div className="pro-form-grid">
              <div className="pro-field">
                <label>Header Title</label>
                <input className="pro-input" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Brand Accent Color</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input type="color" value={form.primaryColor} onChange={(e) => setForm((p) => ({ ...p, primaryColor: e.target.value }))} style={{ width: 46, height: 38, border: 'none', borderRadius: 8, cursor: 'pointer' }} />
                  <input className="pro-input" value={form.primaryColor} onChange={(e) => setForm((p) => ({ ...p, primaryColor: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="pro-field">
              <label>Greeting Message</label>
              <textarea className="pro-textarea" rows={2} value={form.greeting} onChange={(e) => setForm((p) => ({ ...p, greeting: e.target.value }))} />
            </div>
            <div className="pro-field">
              <label>Optional WhatsApp Fallback Number</label>
              <input className="pro-input" placeholder="+91 98XXXXXXXX" value={form.whatsappNumber} onChange={(e) => setForm((p) => ({ ...p, whatsappNumber: e.target.value }))} />
            </div>
            <button type="submit" className="pro-btn pro-btn-primary" disabled={saving} style={{ alignSelf: 'flex-start' }}>
              <FiSave /> {saving ? 'Saving...' : 'Save Widget Settings'}
            </button>
          </form>

          <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 18, paddingTop: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}><FiCode /> Embed Script Snippet</strong>
              <button
                type="button"
                className="pro-btn pro-btn-emerald pro-btn-sm"
                onClick={() => {
                  navigator.clipboard.writeText(embedCode);
                  toast.success('Embed script copied!');
                }}
              >
                <FiCopy /> Copy Snippet
              </button>
            </div>
            <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 14, borderRadius: 12, fontSize: 12, overflowX: 'auto', margin: 0 }}>
              {embedCode}
            </pre>
          </div>
        </div>

        <div className="pro-card">
          <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Live Widget Preview</h3>
          <div style={{ background: '#f1f5f9', borderRadius: 16, padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 12 }}>
            <div style={{ width: '100%', maxWidth: 300, background: '#fff', borderRadius: 16, overflow: 'hidden', border: '1px solid #e2e8f0', boxShadow: '0 18px 36px rgba(15,23,42,0.14)' }}>
              <div style={{ background: form.primaryColor, color: '#fff', padding: '12px 16px', fontWeight: 700, fontSize: 14 }}>
                {form.title || 'Chat with Us'}
              </div>
              <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <p style={{ margin: 0, fontSize: 12.5, color: '#475569' }}>{form.greeting}</p>
                <input className="pro-input" disabled placeholder="Your Name *" />
                <input className="pro-input" disabled placeholder="Phone / WhatsApp *" />
                <button type="button" className="pro-btn" style={{ background: form.primaryColor, color: '#fff', width: '100%' }}>
                  <FiCheckCircle /> Request Callback
                </button>
                {form.whatsappNumber && (
                  <div style={{ textAlign: 'center', padding: 7, borderRadius: 8, background: '#dcfce7', color: '#166534', fontSize: 12, fontWeight: 700 }}>
                    Open WhatsApp Chat
                  </div>
                )}
              </div>
            </div>
            <div style={{ width: 52, height: 52, borderRadius: 999, background: form.primaryColor, color: '#fff', display: 'grid', placeItems: 'center', fontSize: 22, boxShadow: '0 10px 22px rgba(15,23,42,0.22)' }}>
              💬
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
