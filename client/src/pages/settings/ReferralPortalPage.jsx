import { useCallback, useEffect, useState } from 'react';
import { FiGift, FiCopy, FiRefreshCw, FiDollarSign } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function ReferralPortalPage() {
  const [codes, setCodes] = useState([]);
  const [customCode, setCustomCode] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/referrals');
      setCodes(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load referral portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/referrals/generate', { customCode });
      toast.success(res.data?.message || 'Referral link ready!');
      setCustomCode('');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not generate referral code.');
    }
  };

  const handleClaim = async () => {
    try {
      const res = await api.post('/referrals/claim-payout');
      toast.success(res.data?.message || 'Payout requested!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'No available balance yet.');
    }
  };

  const copyLink = (code) => {
    const url = `${window.location.origin}/signup?ref=${encodeURIComponent(code)}`;
    navigator.clipboard?.writeText(url).then(() => toast.success(`Copied: ${url}`), () => toast.info(url));
  };

  const primary = codes[0] || null;
  const available = primary ? Math.max(0, Number(primary.earningsTotal || 0) - Number(primary.payoutsClaimed || 0)) : 0;

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiGift /> SaaS Referral &amp; Reseller Portal</h1>
          <p className="pro-hero-sub">Share your partner link to bring new businesses and earn recurring commission credits.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading referral stats...</div>
      ) : !primary ? (
        <form className="pro-card" onSubmit={handleGenerate} style={{ display: 'grid', gap: 12, maxWidth: 480 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Create Your Partner Referral Link</h2>
          <label className="pro-field">Custom Code (optional, e.g. MYAGENCY)
            <input className="pro-input" value={customCode} onChange={(e) => setCustomCode(e.target.value.toUpperCase())} placeholder="Leave blank for auto code" />
          </label>
          <button type="submit" className="pro-btn pro-btn-primary">Generate Referral Code (15% Commission)</button>
        </form>
      ) : (
        <>
          <div className="pro-kpi-grid">
            <div className="pro-kpi"><span className="pro-kpi-label">Link Clicks</span><strong className="pro-kpi-val">{primary.clicks || 0}</strong></div>
            <div className="pro-kpi"><span className="pro-kpi-label">Referred Signups</span><strong className="pro-kpi-val">{primary.signups || 0}</strong></div>
            <div className="pro-kpi"><span className="pro-kpi-label">Paid Conversions</span><strong className="pro-kpi-val">{primary.convertedCount || 0}</strong></div>
            <div className="pro-kpi"><span className="pro-kpi-label">Available Earnings</span><strong className="pro-kpi-val" style={{ color: '#059669' }}>{inr(available)}</strong><span className="pro-kpi-sub">{primary.commissionRate}% recurring rate</span></div>
          </div>

          <div className="pro-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 12, opacity: 0.72, fontWeight: 700 }}>YOUR PARTNER SIGNUP LINK</div>
              <code style={{ fontSize: 14 }}>{`${window.location.origin}/signup?ref=${primary.code}`}</code>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="pro-btn pro-btn-primary" onClick={() => copyLink(primary.code)}><FiCopy /> Copy Referral Link</button>
              <button type="button" className="pro-btn pro-btn-emerald" disabled={available <= 0} onClick={handleClaim}><FiDollarSign /> Claim Payout</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
