import { useEffect, useState, useCallback } from 'react';
import {
  FiAward,
  FiTarget,
  FiTrendingUp,
  FiDollarSign,
  FiMail,
  FiCopy,
  FiPlus,
  FiX,
  FiSun,
} from 'react-icons/fi';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const currentMonth = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

export default function SalesTargetsHub() {
  const [month, setMonth] = useState(currentMonth());
  const [leaderboard, setLeaderboard] = useState([]);
  const [teamUsers, setTeamUsers] = useState([]);
  const [summary, setSummary] = useState({ totalTargetRevenue: 0, totalActualRevenue: 0, totalDealsWon: 0, totalCommissionPool: 0 });
  const [isManager, setIsManager] = useState(false);
  const [briefing, setBriefing] = useState(null);
  const [briefingForm, setBriefingForm] = useState({ enabled: false, sendHourIst: 9, recipientEmails: '' });
  const [loading, setLoading] = useState(true);
  const [showTargetModal, setShowTargetModal] = useState(false);
  const [targetForm, setTargetForm] = useState({
    userId: '',
    revenueTarget: 100000,
    dealsTarget: 5,
    leadsTarget: 40,
    callsTarget: 80,
    commissionPercent: 5,
    bonusAmount: 5000,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tRes, bRes] = await Promise.all([
        proSuiteService.getSalesTargets(month),
        proSuiteService.getMorningBriefing(),
      ]);
      setLeaderboard(tRes.data?.leaderboard || []);
      setTeamUsers(tRes.data?.teamUsers || []);
      if (tRes.data?.summary) setSummary(tRes.data.summary);
      setIsManager(Boolean(tRes.data?.isManager));
      const bf = bRes.data?.briefing;
      if (bf) {
        setBriefing(bf);
        setBriefingForm({
          enabled: Boolean(bf.briefingSettings?.enabled),
          sendHourIst: bf.briefingSettings?.sendHourIst || 9,
          recipientEmails: (bf.briefingSettings?.recipientEmails || []).join(', '),
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load sales targets');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveTarget = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.upsertSalesTarget({ ...targetForm, month });
      toast.success('Target saved!');
      setShowTargetModal(false);
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save target');
    }
  };

  const handleSaveBriefing = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.updateBriefingSettings(briefingForm);
      toast.success('Morning briefing settings saved!');
      loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not save briefing settings');
    }
  };

  const handleSendBriefingNow = async () => {
    try {
      const res = await proSuiteService.sendMorningBriefingNow();
      toast.success(`Briefing emailed to ${(res.data?.sentTo || []).join(', ')}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send briefing email');
    }
  };

  const copyWhatsAppReport = () => {
    if (!briefing?.whatsappText) return;
    navigator.clipboard.writeText(briefing.whatsappText);
    toast.success('WhatsApp morning report copied!');
  };

  const totalPct = summary.totalTargetRevenue > 0
    ? Math.min(100, Math.round((summary.totalActualRevenue / summary.totalTargetRevenue) * 100))
    : 0;

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiAward style={{ color: '#f59e0b' }} /> Sales Targets &amp; Morning Briefing</h1>
          <p className="pro-hero-sub">Live leaderboard, incentives &amp; automated 9 AM Founder daily digest.</p>
        </div>
        <div className="pro-actions">
          <input type="month" className="pro-input" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          {isManager && (
            <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowTargetModal(true)}>
              <FiPlus /> Set Target
            </button>
          )}
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiTarget /> Team Target</div>
          <div className="pro-kpi-val">₹{summary.totalTargetRevenue.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">For {month}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiTrendingUp /> Achieved Revenue</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>₹{summary.totalActualRevenue.toLocaleString('en-IN')}</div>
          <div className="pro-progress" style={{ marginTop: 8 }}>
            <div className="pro-progress-fill" style={{ width: `${totalPct}%` }} />
          </div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiAward /> Deals Won</div>
          <div className="pro-kpi-val">{summary.totalDealsWon}</div>
          <div className="pro-kpi-sub">{totalPct}% revenue attainment</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiDollarSign /> Est. Commission Pool</div>
          <div className="pro-kpi-val">₹{summary.totalCommissionPool.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Includes target bonuses</div>
        </div>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          <h3 style={{ margin: '0 0 14px', fontSize: 16 }}>Monthly Performance Leaderboard</h3>
          {loading ? (
            <div className="pro-empty">Calculating live leaderboard...</div>
          ) : leaderboard.length === 0 ? (
            <div className="pro-empty">No sales targets or activity recorded for {month}. Click <strong>Set Target</strong> to start.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Salesperson</th>
                    <th>Revenue / Target</th>
                    <th>Deals</th>
                    <th>Leads</th>
                    <th>Incentive Est.</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row, idx) => (
                    <tr key={row.userId}>
                      <td>
                        <span className={`pro-badge ${idx === 0 ? 'amber' : idx === 1 ? 'indigo' : 'slate'}`}>
                          #{idx + 1}
                        </span>
                      </td>
                      <td>
                        <strong>{row.name}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>{row.email}</div>
                      </td>
                      <td style={{ minWidth: 170 }}>
                        <strong>₹{row.actual.revenue.toLocaleString('en-IN')}</strong>
                        <span style={{ color: '#64748b', fontSize: 12 }}>
                          {row.target?.revenueTarget ? ` / ₹${row.target.revenueTarget.toLocaleString('en-IN')} (${row.progress.revPct}%)` : ''}
                        </span>
                        <div className="pro-progress" style={{ marginTop: 6 }}>
                          <div className="pro-progress-fill" style={{ width: `${Math.min(100, row.progress.revPct)}%` }} />
                        </div>
                      </td>
                      <td>{row.actual.deals}{row.target?.dealsTarget ? ` / ${row.target.dealsTarget}` : ''}</td>
                      <td>{row.actual.leads}{row.target?.leadsTarget ? ` / ${row.target.leadsTarget}` : ''}</td>
                      <td><strong style={{ color: '#4f46e5' }}>₹{row.commissionEstimate.toLocaleString('en-IN')}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="pro-card">
          <h3 style={{ margin: '0 0 10px', fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
            <FiSun style={{ color: '#f59e0b' }} /> Founder Morning Briefing
          </h3>
          {briefing && (
            <>
              <pre
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 12,
                  fontSize: 12,
                  whiteSpace: 'pre-wrap',
                  fontFamily: 'inherit',
                  color: '#1e293b',
                  margin: '0 0 12px',
                }}
              >
                {briefing.whatsappText}
              </pre>
              <div className="pro-actions" style={{ marginBottom: 14 }}>
                <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={copyWhatsAppReport}>
                  <FiCopy /> Copy WhatsApp Digest
                </button>
                {isManager && (
                  <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={handleSendBriefingNow}>
                    <FiMail /> Email Now
                  </button>
                )}
              </div>
            </>
          )}
          {isManager && (
            <form onSubmit={handleSaveBriefing} style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={briefingForm.enabled}
                  onChange={(e) => setBriefingForm((p) => ({ ...p, enabled: e.target.checked }))}
                />
                Auto-email daily at 09:00 AM IST
              </label>
              <div className="pro-field">
                <label>Recipient Emails (comma-separated)</label>
                <input
                  className="pro-input"
                  placeholder="founder@company.com, head@company.com"
                  value={briefingForm.recipientEmails}
                  onChange={(e) => setBriefingForm((p) => ({ ...p, recipientEmails: e.target.value }))}
                />
              </div>
              <button type="submit" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ alignSelf: 'flex-start' }}>
                Save Briefing Schedule
              </button>
            </form>
          )}
        </div>
      </div>

      {showTargetModal && (
        <div className="pro-modal-backdrop" onClick={() => setShowTargetModal(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Set Monthly Sales Target ({month})</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowTargetModal(false)}><FiX /></button>
            </div>
            <form onSubmit={handleSaveTarget} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-field">
                <label>Team Member *</label>
                <select className="pro-select" required value={targetForm.userId} onChange={(e) => setTargetForm((p) => ({ ...p, userId: e.target.value }))}>
                  <option value="">Select user...</option>
                  {teamUsers.map((u) => <option key={u._id} value={u._id}>{u.name} ({u.email})</option>)}
                </select>
              </div>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Revenue Target (₹)</label>
                  <input type="number" className="pro-input" min={0} value={targetForm.revenueTarget} onChange={(e) => setTargetForm((p) => ({ ...p, revenueTarget: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Deals Target</label>
                  <input type="number" className="pro-input" min={0} value={targetForm.dealsTarget} onChange={(e) => setTargetForm((p) => ({ ...p, dealsTarget: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Leads Target</label>
                  <input type="number" className="pro-input" min={0} value={targetForm.leadsTarget} onChange={(e) => setTargetForm((p) => ({ ...p, leadsTarget: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Commission (%)</label>
                  <input type="number" step="0.5" className="pro-input" min={0} max={100} value={targetForm.commissionPercent} onChange={(e) => setTargetForm((p) => ({ ...p, commissionPercent: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Achievement Bonus (₹)</label>
                  <input type="number" className="pro-input" min={0} value={targetForm.bonusAmount} onChange={(e) => setTargetForm((p) => ({ ...p, bonusAmount: e.target.value }))} />
                </div>
              </div>
              <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowTargetModal(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary">Save Target</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
