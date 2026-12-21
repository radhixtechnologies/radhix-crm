import { useEffect, useState } from 'react';
import { FiCode, FiCopy, FiExternalLink } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import './PublicSite.css';

export default function DeveloperPortal() {
  const [spec, setSpec] = useState(null);
  const [lang, setLang] = useState('curl');

  useEffect(() => {
    api.get('/marketplace/openapi.json')
      .then((res) => setSpec(res.data))
      .catch(() => {});
  }, []);

  const apiBase = spec?.servers?.[0]?.url || `${window.location.origin}/api`;
  const snippets = {
    curl: `curl -X POST "${apiBase}/integrations/v1/leads" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: YOUR_WORKSPACE_API_KEY" \\
  -d '{"name":"Rahul Verma","phone":"+91 98200 12345","email":"rahul@example.com","source":"website"}'`,
    node: `const res = await fetch("${apiBase}/integrations/v1/leads", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-api-key": process.env.RADHIX_API_KEY,
  },
  body: JSON.stringify({
    name: "Rahul Verma",
    phone: "+91 98200 12345",
    email: "rahul@example.com",
    source: "website",
  }),
});
console.log(await res.json());`,
    python: `import requests

r = requests.post(
  "${apiBase}/integrations/v1/leads",
  headers={"x-api-key": "YOUR_WORKSPACE_API_KEY"},
  json={"name": "Rahul Verma", "phone": "+91 98200 12345", "source": "website"},
)
print(r.json())`,
  };

  const hmacVerifySnippet = `import crypto from 'node:crypto';

export function verifyRadhixSignature(secret, timestamp, rawBody, headerSig) {
  const expected = 'sha256=' + crypto
    .createHmac('sha256', secret)
    .update(\`\${timestamp}.\${rawBody}\`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(headerSig || ''));
}`;

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <main className="pub-legal-doc" style={{ maxWidth: 960 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 10, margin: 0 }}>
            <FiCode color="#4f46e5" /> Developer API &amp; Webhooks
          </h1>
          <a href={`${apiBase}/marketplace/openapi.json`} target="_blank" rel="noreferrer" className="pub-btn pub-btn-outline">
            OpenAPI 3.0 JSON <FiExternalLink />
          </a>
        </div>
        <p style={{ color: '#64748b', marginTop: 8 }}>
          Integrate any website, ERP, Zapier, Make.com, n8n, or custom backend with Radhix CRM using workspace API keys and HMAC-SHA256 signed webhooks.
        </p>

        <h2>Quick Start — Push Lead via API Key</h2>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          {['curl', 'node', 'python'].map((k) => (
            <button
              key={k}
              type="button"
              className="pub-btn"
              style={{ padding: '6px 14px', fontSize: 12.5, background: lang === k ? '#4f46e5' : '#f1f5f9', color: lang === k ? '#fff' : '#334155' }}
              onClick={() => setLang(k)}
            >
              {k.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            className="pub-btn pub-btn-outline"
            style={{ padding: '6px 14px', fontSize: 12.5, marginLeft: 'auto' }}
            onClick={() => { navigator.clipboard.writeText(snippets[lang]); toast.success('Snippet copied!'); }}
          >
            <FiCopy /> Copy
          </button>
        </div>
        <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 16, borderRadius: 14, overflowX: 'auto', fontSize: 12.5 }}>
          {snippets[lang]}
        </pre>

        <h2>Verify Outbound Webhook Signature (HMAC-SHA256)</h2>
        <p style={{ fontSize: 14 }}>Every outbound webhook includes <code>X-Radhix-Event</code>, <code>X-Radhix-Timestamp</code>, and <code>X-Radhix-Signature</code> headers.</p>
        <pre style={{ background: '#0f172a', color: '#e2e8f0', padding: 16, borderRadius: 14, overflowX: 'auto', fontSize: 12.5 }}>
          {hmacVerifySnippet}
        </pre>

        <h2>Core Endpoints ({Object.keys(spec?.paths || {}).length})</h2>
        <div className="pub-card" style={{ padding: 0, overflow: 'hidden' }}>
          {Object.entries(spec?.paths || {}).map(([path, methods]) =>
            Object.entries(methods).map(([method, info]) => (
              <div key={`${method}-${path}`} style={{ padding: '14px 18px', borderBottom: '1px solid #f1f5f9', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 9px', borderRadius: 6, background: method === 'get' ? '#dcfce7' : '#e0e7ff', color: method === 'get' ? '#166534' : '#3730a3', textTransform: 'uppercase' }}>
                  {method}
                </span>
                <code style={{ fontWeight: 700, fontSize: 13 }}>{path}</code>
                <span style={{ color: '#64748b', fontSize: 13 }}>{info.summary}</span>
              </div>
            ))
          )}
        </div>
      </main>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
