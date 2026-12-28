import { useEffect, useState } from 'react';
import { FiAlertTriangle, FiRefreshCw, FiTrendingDown } from 'react-icons/fi';
import api from '../../services/api';
import toast from '../../utils/toast';

export default function DealRiskAlertsPanel() {
  const [data, setData] = useState({ stuckDeals: [], churnRisks: [], summary: {} });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/launch-suite/risk-alerts');
      setData(res.data?.data || { stuckDeals: [], churnRisks: [], summary: {} });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load risk alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const { stuckDeals = [], churnRisks = [], summary = {} } = data;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h3 style={{ margin: 0 }}>AI Deal Risk &amp; Churn Alerts</h3>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#64748b' }}>
            Automatically detects deals stuck 14+ days and clients with overdue invoices + open support tickets.
          </p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={load} disabled={loading}>
          <FiRefreshCw /> Refresh Alerts
        </button>
      </div>

      <div className="pro-kpi-grid" style={{ marginBottom: 0 }}>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiAlertTriangle /> Stuck Deals (14+ days)</span>
          <div className="pro-kpi-value">{summary.stuckCount ?? 0}</div>
          <span className="pro-kpi-sub">₹{Number(summary.stuckValue || 0).toLocaleString('en-IN')} at risk</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiTrendingDown /> Churn Risk Clients</span>
          <div className="pro-kpi-value">{summary.churnRiskCount ?? 0}</div>
          <span className="pro-kpi-sub">Overdue bills + tickets</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">High Severity Alerts</span>
          <div className="pro-kpi-value" style={{ color: '#dc2626' }}>{summary.highRiskCount ?? 0}</div>
          <span className="pro-kpi-sub">Needs immediate outreach</span>
        </div>
      </div>

      {loading ? (
        <div className="pro-card" style={{ color: '#64748b' }}>Analyzing active deals, invoices &amp; support tickets...</div>
      ) : (
        <div className="pro-grid-2">
          <div className="pro-card">
            <h4 style={{ margin: '0 0 10px' }}>Stuck Pipeline Deals ({stuckDeals.length})</h4>
            {stuckDeals.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: 13 }}>No deals stuck past 14 days.</p>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead>
                    <tr>
                      <th>Deal</th>
                      <th>Stage</th>
                      <th>Stuck</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stuckDeals.map((d) => (
                      <tr key={d.id}>
                        <td><strong>{d.title}</strong></td>
                        <td>{d.stage}</td>
                        <td>
                          <span className={`pro-badge ${d.riskLevel === 'high' ? 'pro-badge-danger' : 'pro-badge-warning'}`}>
                            {d.daysStuck}d
                          </span>
                        </td>
                        <td>₹{Number(d.value || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="pro-card">
            <h4 style={{ margin: '0 0 10px' }}>Churn Risk Clients ({churnRisks.length})</h4>
            {churnRisks.length === 0 ? (
              <p style={{ color: '#64748b', fontSize: 13 }}>No clients showing overdue + ticket churn signals.</p>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Signal</th>
                      <th>Overdue</th>
                    </tr>
                  </thead>
                  <tbody>
                    {churnRisks.map((c) => (
                      <tr key={c.clientId}>
                        <td><strong>{c.clientName}</strong></td>
                        <td style={{ fontSize: 12.5 }}>{c.reason}</td>
                        <td>
                          <span className={`pro-badge ${c.riskLevel === 'high' ? 'pro-badge-danger' : 'pro-badge-warning'}`}>
                            ₹{Number(c.overdueAmount || 0).toLocaleString('en-IN')}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
