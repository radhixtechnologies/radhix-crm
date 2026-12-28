import { useEffect, useState, useCallback } from 'react';
import {
  FiDollarSign,
  FiAlertTriangle,
  FiClock,
  FiMail,
  FiCopy,
  FiExternalLink,
  FiSettings,
  FiRefreshCw,
} from 'react-icons/fi';
import { FaWhatsapp } from 'react-icons/fa';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const STAGE_BADGE = {
  overdue_critical: 'red',
  overdue_mid: 'red',
  overdue_early: 'amber',
  due_today: 'amber',
  upcoming: 'indigo',
  future: 'slate',
};

export default function PaymentRecoveryHub() {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ totalReceivable: 0, upcomingAmount: 0, dueTodayAmount: 0, overdueAmount: 0, overdueCount: 0, totalCount: 0 });
  const [stageFilter, setStageFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [config, setConfig] = useState({
    upiId: '',
    upiName: '',
    autoDripEnabled: false,
    daysBeforeDue: 3,
    overdueFollowUpDays: 3,
  });

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await proSuiteService.getPaymentRecoveryQueue();
      setItems(res.data?.items || []);
      if (res.data?.summary) setSummary(res.data.summary);
      if (res.data?.config) {
        setConfig({
          upiId: res.data.config.upiId || '',
          upiName: res.data.config.upiName || '',
          autoDripEnabled: Boolean(res.data.config.paymentRecoverySettings?.autoDripEnabled),
          daysBeforeDue: res.data.config.paymentRecoverySettings?.daysBeforeDue || 3,
          overdueFollowUpDays: res.data.config.paymentRecoverySettings?.overdueFollowUpDays || 3,
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load recovery queue');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.updateRecoverySettings(config);
      toast.success('UPI & Recovery drip settings updated!');
      setShowSettings(false);
      loadQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update settings');
    }
  };

  const handleEmailRemind = async (inv) => {
    try {
      await proSuiteService.sendRecoveryReminder(inv._id, 'email');
      toast.success(`Email reminder sent to ${inv.clientEmail}`);
      loadQueue();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Email reminder failed');
    }
  };

  const handleWhatsAppRemind = async (inv) => {
    window.open(inv.whatsappUrl, '_blank', 'noopener,noreferrer');
    try {
      await proSuiteService.sendRecoveryReminder(inv._id, 'whatsapp_logged');
      loadQueue();
    } catch {
      // non-fatal log error
    }
  };

  const filtered = items.filter((item) => {
    if (stageFilter === 'overdue') return item.stage.startsWith('overdue');
    if (stageFilter === 'due_today') return item.stage === 'due_today';
    if (stageFilter === 'upcoming') return item.stage === 'upcoming';
    return true;
  });

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiDollarSign style={{ color: '#4f46e5' }} /> UPI Links &amp; Payment Recovery</h1>
          <p className="pro-hero-sub">Collect pending invoices faster with 1-click UPI payment links, WhatsApp reminders &amp; automated overdue drip.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowSettings((s) => !s)}>
            <FiSettings /> UPI &amp; Auto-Drip Settings
          </button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={loadQueue}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="pro-card" style={{ marginBottom: 18 }}>
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>UPI &amp; Automated Drip Configuration</h3>
          <form onSubmit={handleSaveSettings} className="pro-form-grid">
            <div className="pro-field">
              <label>Merchant UPI ID</label>
              <input className="pro-input" placeholder="business@okaxis" value={config.upiId} onChange={(e) => setConfig((p) => ({ ...p, upiId: e.target.value }))} />
            </div>
            <div className="pro-field">
              <label>Payee Display Name</label>
              <input className="pro-input" placeholder="Radhix Technologies" value={config.upiName} onChange={(e) => setConfig((p) => ({ ...p, upiName: e.target.value }))} />
            </div>
            <div className="pro-field">
              <label>Remind Days Before Due</label>
              <input type="number" className="pro-input" min={1} max={14} value={config.daysBeforeDue} onChange={(e) => setConfig((p) => ({ ...p, daysBeforeDue: e.target.value }))} />
            </div>
            <div className="pro-field">
              <label>Follow-up Gap (Days)</label>
              <input type="number" className="pro-input" min={1} max={30} value={config.overdueFollowUpDays} onChange={(e) => setConfig((p) => ({ ...p, overdueFollowUpDays: e.target.value }))} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={config.autoDripEnabled}
                  onChange={(e) => setConfig((p) => ({ ...p, autoDripEnabled: e.target.checked }))}
                />
                Auto-Email Drip (11 AM IST)
              </label>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button type="submit" className="pro-btn pro-btn-primary">Save Settings</button>
            </div>
          </form>
        </div>
      )}

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiDollarSign /> Total Receivable</div>
          <div className="pro-kpi-val">₹{summary.totalReceivable.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">{summary.totalCount} open invoices</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiAlertTriangle style={{ color: '#dc2626' }} /> Overdue</div>
          <div className="pro-kpi-val" style={{ color: '#dc2626' }}>₹{summary.overdueAmount.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">{summary.overdueCount} invoices past due</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiClock style={{ color: '#d97706' }} /> Due Today</div>
          <div className="pro-kpi-val" style={{ color: '#d97706' }}>₹{summary.dueTodayAmount.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Send gentle reminder today</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiClock /> Upcoming Soon</div>
          <div className="pro-kpi-val">₹{summary.upcomingAmount.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Within {config.daysBeforeDue} days</div>
        </div>
      </div>

      {/* Receivables Ageing Summary */}
      {(() => {
        const buckets = items.reduce(
          (acc, inv) => {
            const offset = Number(inv.daysOffset ?? 0);
            const bal = Number(inv.balance ?? 0);
            if (offset >= 0) { acc.current.amount += bal; acc.current.count += 1; }
            else if (Math.abs(offset) <= 30) { acc.d30.amount += bal; acc.d30.count += 1; }
            else if (Math.abs(offset) <= 60) { acc.d60.amount += bal; acc.d60.count += 1; }
            else if (Math.abs(offset) <= 90) { acc.d90.amount += bal; acc.d90.count += 1; }
            else { acc.d90p.amount += bal; acc.d90p.count += 1; }
            return acc;
          },
          {
            current: { label: 'Not Due', amount: 0, count: 0, color: '#059669' },
            d30: { label: '1–30 Days', amount: 0, count: 0, color: '#d97706' },
            d60: { label: '31–60 Days', amount: 0, count: 0, color: '#ea580c' },
            d90: { label: '61–90 Days', amount: 0, count: 0, color: '#dc2626' },
            d90p: { label: '90+ Days', amount: 0, count: 0, color: '#991b1b' },
          }
        );
        return (
          <div className="pro-card" style={{ marginBottom: 18, padding: '14px 18px' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#475569', marginBottom: 10 }}>
              Receivables Ageing Breakdown
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 10 }}>
              {Object.values(buckets).map((b) => (
                <div key={b.label} style={{ padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border, #e2e8f0)', background: 'var(--surface, #f8fafc)' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: b.color }}>{b.label}</div>
                  <div style={{ fontSize: 16, fontWeight: 800, marginTop: 2 }}>₹{Math.round(b.amount).toLocaleString('en-IN')}</div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>{b.count} {b.count === 1 ? 'invoice' : 'invoices'}</div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      <div className="pro-tabs">
        {[
          { id: 'all', label: `All (${items.length})` },
          { id: 'overdue', label: `Overdue (${summary.overdueCount})` },
          { id: 'due_today', label: 'Due Today' },
          { id: 'upcoming', label: 'Upcoming' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pro-tab ${stageFilter === tab.id ? 'active' : ''}`}
            onClick={() => setStageFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading pending invoices...</div>
        ) : filtered.length === 0 ? (
          <div className="pro-empty">All clear! No invoices in this recovery stage.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Client</th>
                  <th>Balance Due</th>
                  <th>Due Date / Stage</th>
                  <th>Reminders</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((inv) => (
                  <tr key={inv._id}>
                    <td><strong>{inv.invoiceNumber}</strong></td>
                    <td>
                      <strong>{inv.clientName}</strong>
                      <div style={{ fontSize: 11.5, color: '#64748b' }}>{inv.clientPhone || inv.clientEmail}</div>
                    </td>
                    <td><strong style={{ color: '#dc2626' }}>₹{Math.round(inv.balance).toLocaleString('en-IN')}</strong></td>
                    <td>
                      <span className={`pro-badge ${STAGE_BADGE[inv.stage] || 'slate'}`}>{inv.stageLabel}</span>
                      <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 3 }}>
                        {new Date(inv.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </div>
                    </td>
                    <td>
                      {inv.reminderCount} sent
                      {inv.lastReminderSentAt && (
                        <div style={{ fontSize: 11, color: '#64748b' }}>
                          Last: {new Date(inv.lastReminderSentAt).toLocaleDateString('en-IN')}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="pro-actions" style={{ gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => handleWhatsAppRemind(inv)}>
                          <FaWhatsapp /> WhatsApp
                        </button>
                        <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => handleEmailRemind(inv)}>
                          <FiMail /> Email
                        </button>
                        {inv.upiLink && (
                          <>
                            <button
                              type="button"
                              className="pro-btn pro-btn-ghost pro-btn-sm"
                              onClick={() => {
                                navigator.clipboard.writeText(inv.upiLink);
                                toast.success('UPI link copied!');
                              }}
                              title="Copy UPI payment link"
                            >
                              <FiCopy /> UPI
                            </button>
                            <a href={inv.upiLink} className="pro-btn pro-btn-ghost pro-btn-sm" title="Open UPI app">
                              <FiExternalLink />
                            </a>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
