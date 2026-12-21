import { useEffect, useState, useCallback } from 'react';
import { FiCheckCircle, FiAlertTriangle, FiRefreshCw, FiActivity } from 'react-icons/fi';
import api from '../../services/api';
import { PublicNavbar, PublicFooter, CookieConsentBar } from './PublicLayout';
import './PublicSite.css';

export default function StatusPage() {
  const [checks, setChecks] = useState({ api: 'checking', db: 'checking', latencyMs: null, checkedAt: null });

  const runProbe = useCallback(async () => {
    setChecks((p) => ({ ...p, api: 'checking', db: 'checking' }));
    const t0 = performance.now();
    let apiStatus = 'down';
    let dbStatus = 'down';
    try {
      const h = await api.get('/health');
      if (h.status === 200) apiStatus = 'operational';
    } catch {
      apiStatus = 'degraded';
    }
    try {
      const r = await api.get('/ready');
      dbStatus = r.status === 200 ? 'operational' : 'degraded';
    } catch {
      dbStatus = 'degraded';
    }
    setChecks({
      api: apiStatus,
      db: dbStatus,
      latencyMs: Math.round(performance.now() - t0),
      checkedAt: new Date().toLocaleTimeString('en-IN'),
    });
  }, []);

  useEffect(() => {
    runProbe();
  }, [runProbe]);

  const allOk = checks.api === 'operational' && checks.db === 'operational';
  const services = [
    { name: 'Web Application (React SPA)', state: 'operational' },
    { name: 'REST API Gateway', state: checks.api },
    { name: 'Primary Database (MongoDB)', state: checks.db },
    { name: 'Real-Time Live Stream (SSE)', state: checks.api },
    { name: 'Lead Webhooks & Capture Engine', state: checks.api },
    { name: 'Public Portals & Embeddable Widget', state: checks.api },
  ];

  return (
    <div className="pub-shell">
      <PublicNavbar />
      <main className="pub-legal-doc">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div>
            <h1 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 10 }}>
              <FiActivity color={allOk ? '#10b981' : '#f59e0b'} /> System Status
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#64748b' }}>
              Live probe results · Last checked: {checks.checkedAt || '—'} · Latency: {checks.latencyMs != null ? `${checks.latencyMs} ms` : '—'}
            </p>
          </div>
          <button type="button" className="pub-btn pub-btn-outline" onClick={runProbe}>
            <FiRefreshCw /> Re-check Now
          </button>
        </div>

        <div
          style={{
            padding: '18px 22px',
            borderRadius: 16,
            marginBottom: 24,
            background: allOk ? '#ecfdf5' : '#fffbeb',
            border: `1px solid ${allOk ? '#6ee7b7' : '#fcd34d'}`,
            color: allOk ? '#065f46' : '#92400e',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          {allOk ? <FiCheckCircle size={22} /> : <FiAlertTriangle size={22} />}
          {allOk ? 'All Core Systems Operational' : checks.api === 'checking' ? 'Running live health probes...' : 'One or more checks returned degraded status'}
        </div>

        <div className="pub-card" style={{ padding: 0, overflow: 'hidden' }}>
          {services.map((s) => (
            <div
              key={s.name}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '14px 20px',
                borderBottom: '1px solid #f1f5f9',
                fontSize: 14,
              }}
            >
              <strong>{s.name}</strong>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: 999,
                  background: s.state === 'operational' ? '#dcfce7' : s.state === 'checking' ? '#f1f5f9' : '#fee2e2',
                  color: s.state === 'operational' ? '#166534' : s.state === 'checking' ? '#475569' : '#991b1b',
                  textTransform: 'capitalize',
                }}
              >
                {s.state}
              </span>
            </div>
          ))}
        </div>
      </main>
      <PublicFooter />
      <CookieConsentBar />
    </div>
  );
}
