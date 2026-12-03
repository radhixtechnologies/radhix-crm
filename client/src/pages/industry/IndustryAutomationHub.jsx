import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FiCalendar,
  FiCheck,
  FiCopy,
  FiExternalLink,
  FiPlay,
  FiRefreshCw,
  FiZap,
} from 'react-icons/fi';
import { growthService } from '../../services/growthService';
import { useAuth } from '../../context/AuthContext';
import { useIndustrySuite } from '../../context/IndustrySuiteContext';
import './IndustryAutomationHub.css';

const IndustryAutomationHub = () => {
  const { user, isSuperAdmin } = useAuth();
  const { availableSuites } = useIndustrySuite();
  const companyId = user?.company?._id || (typeof user?.company === 'string' ? user.company : '');
  const companyQuery = companyId ? `?companyId=${encodeURIComponent(companyId)}` : '';
  const [loading, setLoading] = useState(true);
  const [runningRetention, setRunningRetention] = useState(false);
  const [copiedId, setCopiedId] = useState('');
  const [filterVertical, setFilterVertical] = useState('');
  const [notice, setNotice] = useState('');
  const [data, setData] = useState({
    presets: [],
    bookings: [],
    retention: {
      expiringGymMembers: [],
      dueInstallments: [],
      serviceDueJobs: [],
      upcomingBookings: [],
    },
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await growthService.getIndustryAutomationDashboard(
        filterVertical ? { vertical: filterVertical } : {}
      );
      if (res.data?.success) {
        setData(res.data.data);
      }
    } catch (err) {
      console.error('Error loading industry automation hub:', err);
    } finally {
      setLoading(false);
    }
  }, [filterVertical]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCopyLink = async (id) => {
    const url = `${window.location.origin}/book/${id}${companyQuery}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // Clipboard blocked fallback ignored
    }
  };

  const handleUpdateStatus = async (bookingId, status) => {
    try {
      const res = await growthService.updateIndustryBookingStatus(bookingId, status);
      if (res.data?.success) {
        setNotice(res.data.message);
        setTimeout(() => setNotice(''), 4000);
        await loadData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Unable to update booking status');
    }
  };

  const handleRunRetention = async () => {
    try {
      setRunningRetention(true);
      const res = await growthService.runIndustryRetentionNow();
      if (res.data?.success) {
        setNotice(res.data.message);
        await loadData();
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Retention run failed');
    } finally {
      setRunningRetention(false);
    }
  };

  const ret = data.retention || {};
  const allowedPresetIds = new Set((availableSuites || []).map((s) => s.id));
  const visiblePresets = isSuperAdmin
    ? (data.presets || [])
    : (data.presets || []).filter((p) => allowedPresetIds.size === 0 || allowedPresetIds.has(p.id));

  return (
    <div className="ind-auto-page">
      <div className="ind-auto-hero">
        <div>
          <h1>
            <FiZap /> Industry Booking Portals & Retention Engine
          </h1>
          <p>
            Share vertical booking pages across all 11 industries, manage instant online bookings, and automate Gym renewals, Coaching fee reminders & Auto service-due alerts.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary"
            disabled={runningRetention}
            onClick={handleRunRetention}
            style={{ background: '#10b981', border: 'none', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <FiPlay /> {runningRetention ? 'Running Sweep...' : 'Run Retention Reminders Now'}
          </button>
          <button type="button" className="btn btn-secondary" onClick={loadData}>
            <FiRefreshCw /> Refresh
          </button>
        </div>
      </div>

      {notice && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', background: '#dcfce7', color: '#166534', fontWeight: 600, fontSize: '13.5px', marginBottom: '16px' }}>
          {notice}
        </div>
      )}

      <div className="ind-kpi-row">
        <div className="ind-kpi-box">
          <span>Online Bookings</span>
          <strong>{data.bookings?.length || 0}</strong>
        </div>
        <div className="ind-kpi-box">
          <span>Gym Expiring (7d)</span>
          <strong>{ret.expiringGymMembers?.length || 0}</strong>
        </div>
        <div className="ind-kpi-box">
          <span>Institute Fees Due</span>
          <strong>{ret.dueInstallments?.length || 0}</strong>
        </div>
        <div className="ind-kpi-box">
          <span>Auto 6-Mo Service Due</span>
          <strong>{ret.serviceDueJobs?.length || 0}</strong>
        </div>
      </div>

      <div className="ind-card">
        <h3 style={{ margin: '0 0 4px', fontSize: '16px', fontWeight: 700 }}>
          Public Slot & Trial Booking Links (All 11 Industries)
        </h3>
        <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
          Embed or share these direct links on Instagram, Google Business & WhatsApp — bookings auto-create Leads, Follow-ups, Bell Alerts & WhatsApp confirmations.
        </p>

        <div className="ind-links-grid">
          {visiblePresets.map((preset) => (
            <div key={preset.id} className="ind-link-card">
              <div style={{ fontWeight: 700, fontSize: '13.5px', color: '#0f172a' }}>
                {preset.emoji} {preset.name}
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>{preset.bookingTitle}</div>
              <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  onClick={() => handleCopyLink(preset.id)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  {copiedId === preset.id ? <FiCheck color="#16a34a" /> : <FiCopy />}
                  {copiedId === preset.id ? 'Copied!' : 'Copy Link'}
                </button>
                <a
                  href={`/book/${preset.id}${companyQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-sm btn-primary"
                  style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  Open <FiExternalLink size={12} />
                </a>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="ind-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FiCalendar color="#2563eb" /> Recent Online Slot & Trial Bookings
          </h3>
          <select
            value={filterVertical}
            onChange={(e) => setFilterVertical(e.target.value)}
            style={{ padding: '7px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
          >
            <option value="">All Industries</option>
            {visiblePresets.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="ind-table">
            <thead>
              <tr>
                <th>Ref Code</th>
                <th>Customer</th>
                <th>Industry & Service</th>
                <th>Date & Slot</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (data.bookings || []).length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}>Loading bookings...</td></tr>
              ) : (data.bookings || []).length === 0 ? (
                <tr><td colSpan={6} style={{ textAlign: 'center', padding: '24px', color: '#64748b' }}>No online bookings yet. Share any booking link above to test!</td></tr>
              ) : (
                (data.bookings || []).map((bk) => (
                  <tr key={bk._id}>
                    <td style={{ fontWeight: 700 }}>{bk.confirmationCode}</td>
                    <td>
                      {bk.lead?._id ? (
                        <Link to={`/sales/leads/${bk.lead._id}`} style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}>
                          {bk.customerName}
                        </Link>
                      ) : (
                        <strong>{bk.customerName}</strong>
                      )}
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{bk.customerPhone}</div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>
                        {String(bk.vertical || 'general').replace(/-/g, ' ')}
                      </div>
                      <div style={{ fontSize: '12px', color: '#475569' }}>{bk.serviceName}</div>
                    </td>
                    <td>
                      {bk.preferredDate && !Number.isNaN(new Date(bk.preferredDate).getTime())
                        ? new Date(bk.preferredDate).toLocaleDateString('en-IN')
                        : '—'}{' '}
                      • <strong>{bk.timeSlot || 'TBD'}</strong>
                    </td>
                    <td>
                      <span
                        style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          background: bk.status === 'confirmed' ? '#dcfce7' : bk.status === 'completed' ? '#dbeafe' : '#fef3c7',
                          color: bk.status === 'confirmed' ? '#166534' : bk.status === 'completed' ? '#1d4ed8' : '#92400e',
                        }}
                      >
                        {bk.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        {bk.status === 'pending' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => handleUpdateStatus(bk._id, 'confirmed')}
                          >
                            Confirm & WA
                          </button>
                        )}
                        {bk.status !== 'completed' && (
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            onClick={() => handleUpdateStatus(bk._id, 'completed')}
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default IndustryAutomationHub;
