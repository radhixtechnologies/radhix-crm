import { useEffect, useState, useCallback } from 'react';
import {
  FiActivity,
  FiDatabase,
  FiServer,
  FiMail,
  FiRefreshCw,
  FiHardDrive,
  FiRadio,
  FiAlertCircle,
  FiCheckCircle,
  FiDownload,
} from 'react-icons/fi';
import api from '../../services/api';
import { launchService } from '../../services/launchService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const formatUptime = (sec = 0) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
};

export default function OpsHealthDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testingSmtp, setTestingSmtp] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await launchService.getOpsHealth(statusFilter ? { status: statusFilter } : {});
      setData(res.data?.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load ops health');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReplay = async (id) => {
    try {
      await launchService.replayWebhookLog(id);
      toast.success('Webhook replayed into lead intake!');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Replay failed');
    }
  };

  const handleTestSmtp = async (e) => {
    e.preventDefault();
    setTestingSmtp(true);
    try {
      const res = await launchService.sendTestSmtp(testEmail);
      toast.success(res.data?.message || 'Test email sent!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'SMTP test failed');
    } finally {
      setTestingSmtp(false);
    }
  };

  const handleExportSummary = async () => {
    try {
      const res = await api.get('/launch/ops-health/summary-export', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'radhix-platform-summary.json';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Platform summary JSON exported!');
    } catch {
      toast.error('Export failed');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiActivity style={{ color: '#059669' }} /> Production Ops &amp; Health Center</h1>
          <p className="pro-hero-sub">Live database latency, cron job status, webhook replay logs, encrypted backups &amp; DPDP deletion queue.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={handleExportSummary}><FiDownload /> Export Summary JSON</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={load}><FiRefreshCw /> Refresh Status</button>
        </div>
      </div>

      {loading && !data ? (
        <div className="pro-card pro-empty">Checking live system telemetry...</div>
      ) : data ? (
        <>
          <div className="pro-kpi-grid">
            <div className="pro-kpi">
              <div className="pro-kpi-label"><FiDatabase /> MongoDB</div>
              <div className="pro-kpi-val" style={{ color: data.database.state === 'connected' ? '#059669' : '#dc2626', fontSize: 20 }}>
                {data.database.state.toUpperCase()}
              </div>
              <div className="pro-kpi-sub">Ping: {data.database.pingMs ?? '—'} ms</div>
            </div>
            <div className="pro-kpi">
              <div className="pro-kpi-label"><FiServer /> Runtime</div>
              <div className="pro-kpi-val" style={{ fontSize: 20 }}>{formatUptime(data.system.uptimeSeconds)}</div>
              <div className="pro-kpi-sub">{data.system.nodeVersion} · {data.system.rssMb} MB RSS</div>
            </div>
            <div className="pro-kpi">
              <div className="pro-kpi-label"><FiRadio /> Live SSE Streams</div>
              <div className="pro-kpi-val">{data.realtime.activeSseConnections}</div>
              <div className="pro-kpi-sub">Active browser tabs</div>
            </div>
            <div className="pro-kpi">
              <div className="pro-kpi-label"><FiHardDrive /> Storage Provider</div>
              <div className="pro-kpi-val" style={{ fontSize: 16 }}>{data.storage.cloudConfigured ? 'S3/R2 Ready' : 'Local Disk'}</div>
              <div className="pro-kpi-sub">{data.storage.uploadsRootExists ? 'Uploads root OK' : 'Missing dir'}</div>
            </div>
          </div>

          {data.backup && (
            <div className="pro-card" style={{ marginBottom: 18, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div>
                <strong style={{ fontSize: 14.5 }}>Encrypted Database Backup (AES-256-GCM)</strong>
                <div style={{ fontSize: 12.5, color: '#64748b' }}>Schedule: {data.backup.schedule}</div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className={`pro-badge ${data.backup.enabled ? 'green' : 'amber'}`}>{data.backup.enabled ? 'Enabled' : 'Disabled'}</span>
                <span className={`pro-badge ${data.backup.dirConfigured ? 'green' : 'slate'}`}>Dir: {data.backup.dirConfigured ? 'Set' : 'Not Set'}</span>
                <span className={`pro-badge ${data.backup.keyConfigured ? 'green' : 'slate'}`}>Key: {data.backup.keyConfigured ? 'Set' : 'Not Set'}</span>
              </div>
            </div>
          )}

          <div className="pro-grid-2" style={{ marginBottom: 18 }}>
            <div className="pro-card" style={{ marginTop: 0 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Configured Integrations</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {Object.entries(data.integrationsConfigured || {}).map(([key, on]) => (
                  <span key={key} className={`pro-badge ${on ? 'green' : 'slate'}`}>
                    {on ? <FiCheckCircle /> : <FiAlertCircle />} {key}: {on ? 'Set' : 'Not Set'}
                  </span>
                ))}
              </div>
              <form onSubmit={handleTestSmtp} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                <input
                  type="email"
                  className="pro-input"
                  placeholder="Diagnostic email (optional)..."
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                />
                <button type="submit" className="pro-btn pro-btn-ghost" disabled={testingSmtp}>
                  <FiMail /> {testingSmtp ? 'Sending...' : 'Test SMTP'}
                </button>
              </form>
            </div>

            <div className="pro-card" style={{ marginTop: 0 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>DPDP Account Deletion Queue ({data.deletionRequests?.length || 0})</h3>
              {!data.deletionRequests?.length ? (
                <div style={{ color: '#64748b', fontSize: 13 }}>No pending deletion requests.</div>
              ) : (
                data.deletionRequests.map((c) => (
                  <div key={c._id} style={{ padding: '8px 0', borderBottom: '1px solid #f1f5f9', fontSize: 13 }}>
                    <strong>{c.name}</strong> ({c.email})
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      {c.deletionRequest?.reason || 'No reason provided'} · {c.deletionRequest?.requestedAt ? new Date(c.deletionRequest.requestedAt).toLocaleString('en-IN') : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pro-card" style={{ marginBottom: 18 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Scheduled Cron Jobs ({data.crons?.length || 0})</h3>
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Schedule</th>
                    <th>Status</th>
                    <th>Runs</th>
                    <th>Last Run</th>
                    <th>Duration / Error</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.crons || []).map((c) => (
                    <tr key={c.name}>
                      <td><strong>{c.name}</strong></td>
                      <td><code>{c.schedule}</code></td>
                      <td><span className={`pro-badge ${c.lastStatus === 'ok' ? 'green' : c.lastStatus === 'error' ? 'red' : 'slate'}`}>{c.lastStatus}</span></td>
                      <td>{c.runCount}</td>
                      <td>{c.lastRunAt ? new Date(c.lastRunAt).toLocaleString('en-IN') : 'Awaiting first tick'}</td>
                      <td>{c.lastError ? <span style={{ color: '#dc2626', fontSize: 12 }}>{c.lastError}</span> : `${c.lastDurationMs || 0} ms`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pro-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>Recent Webhook Delivery Logs</h3>
              <select className="pro-select" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Status</option>
                <option value="success">Success</option>
                <option value="failed">Failed</option>
                <option value="ignored">Ignored</option>
              </select>
            </div>
            {!data.webhooks?.length ? (
              <div className="pro-empty">No webhook events logged yet.</div>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Provider</th>
                      <th>Event</th>
                      <th>Status</th>
                      <th>Summary / Error</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.webhooks.map((w) => (
                      <tr key={w._id}>
                        <td>{new Date(w.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                        <td><span className="pro-badge sky">{w.provider}</span></td>
                        <td>{w.eventType}</td>
                        <td><span className={`pro-badge ${w.status === 'success' ? 'green' : w.status === 'failed' ? 'red' : 'amber'}`}>{w.status} ({w.statusCode})</span></td>
                        <td style={{ fontSize: 12 }}>{w.errorMessage || w.payloadSummary}</td>
                        <td>
                          {w.replayPayload && w.status === 'failed' && (
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => handleReplay(w._id)}>
                              <FiRefreshCw /> Replay
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
