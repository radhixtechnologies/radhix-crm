import { Component } from 'react';
import { FiAlertTriangle, FiRefreshCw, FiHome } from 'react-icons/fi';
import { launchService } from '../../services/launchService';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, refId: '', devError: '' };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    const msg = String(error?.message || 'Unexpected render error');
    if (import.meta.env.DEV) {
      this.setState({ devError: msg });
      console.error('[ErrorBoundary]', error);
    }
    // Auto-reload once on stale lazy-chunk failures after a fresh production deploy
    if (/Loading chunk|Failed to fetch dynamically imported module|Importing a module script failed/i.test(msg)) {
      const key = 'radhix_chunk_reload_once';
      if (sessionStorage.getItem(key) !== '1') {
        sessionStorage.setItem(key, '1');
        window.location.reload();
        return;
      }
    }

    launchService.reportClientError({
      kind: 'react_boundary',
      route: window.location.pathname,
      message: msg.slice(0, 260),
    })
      .then((res) => {
        if (res.data?.refId) this.setState({ refId: res.data.refId });
      })
      .catch(() => {});
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#f8fafc', fontFamily: 'Plus Jakarta Sans, Inter, sans-serif' }}>
        <div style={{ maxWidth: 460, width: '100%', background: '#fff', border: '1px solid #e2e8f0', borderRadius: 20, padding: 28, textAlign: 'center', boxShadow: '0 20px 50px rgba(15,23,42,0.08)' }}>
          <div style={{ width: 54, height: 54, borderRadius: 16, background: '#fee2e2', color: '#dc2626', display: 'grid', placeItems: 'center', margin: '0 auto 14px' }}>
            <FiAlertTriangle size={26} />
          </div>
          <h2 style={{ margin: '0 0 8px', color: '#0f172a', fontSize: 22 }}>Something went wrong</h2>
          <p style={{ margin: '0 0 18px', color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>
            We hit an unexpected glitch loading this screen. Your data is safe — try reloading or returning to the dashboard.
          </p>
          {import.meta.env.DEV && this.state.devError && (
            <div style={{ marginBottom: 14, padding: '8px 12px', background: '#fff1f2', border: '1px solid #fecdd3', borderRadius: 10, fontSize: 12, color: '#9f1239', wordBreak: 'break-word', textAlign: 'left', fontFamily: 'monospace' }}>
              {this.state.devError}
            </div>
          )}
          {this.state.refId && (
            <div style={{ marginBottom: 16, padding: '7px 12px', background: '#f1f5f9', borderRadius: 10, fontSize: 12, color: '#334155' }}>
              Error Reference: <strong>{this.state.refId}</strong>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => window.location.reload()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 10, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
            >
              <FiRefreshCw /> Reload Workspace
            </button>
            <a
              href="/dashboard"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '10px 18px', borderRadius: 10, border: '1px solid #cbd5e1', background: '#fff', color: '#0f172a', fontWeight: 700, textDecoration: 'none' }}
            >
              <FiHome /> Go Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
