import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { FiBriefcase, FiCheckCircle, FiPlus, FiRefreshCw, FiTrash2, FiUsers, FiX } from 'react-icons/fi';
import api from '../../services/api';
import toast from '../../utils/toast';
import '../../styles/pro-suite.css';

const EMPTY_SUB = {
  companyName: '',
  contactEmail: '',
  planLabel: 'Starter',
  seatsAllocated: 5,
  monthlyBilling: 2999,
  status: 'trial',
  notes: '',
};

export default function ResellerPortalPage() {
  const [account, setAccount] = useState(null);
  const [summary, setSummary] = useState({
    totalSubTenants: 0,
    activeSubTenants: 0,
    seatPool: 50,
    usedSeats: 0,
    availableSeats: 50,
    grossMrr: 0,
    marginPercent: 20,
    commissionMonthly: 0,
  });
  const [settingsForm, setSettingsForm] = useState({
    agencyName: '',
    brandColor: '#4f46e5',
    customDomain: '',
    seatPool: 50,
    marginPercent: 20,
  });
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [subForm, setSubForm] = useState(EMPTY_SUB);
  const [addingSub, setAddingSub] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/launch-suite/reseller');
      const payload = res.data?.data || {};
      const acct = payload.account || {};
      setAccount(acct);
      setSummary(payload.summary || {});
      setSettingsForm({
        agencyName: acct.agencyName || '',
        brandColor: acct.brandColor || '#4f46e5',
        customDomain: acct.customDomain || '',
        seatPool: acct.seatPool ?? 50,
        marginPercent: acct.marginPercent ?? 20,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load agency reseller portal');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.put('/launch-suite/reseller', settingsForm);
      const payload = res.data?.data || {};
      setAccount(payload.account);
      setSummary(payload.summary);
      toast.success('Agency white-label settings saved');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddSub = async (e) => {
    e.preventDefault();
    setAddingSub(true);
    try {
      const res = await api.post('/launch-suite/reseller/sub-tenants', subForm);
      const payload = res.data?.data || {};
      setAccount(payload.account);
      setSummary(payload.summary);
      setSubForm(EMPTY_SUB);
      setShowAddModal(false);
      toast.success('Client sub-account created');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create sub-account');
    } finally {
      setAddingSub(false);
    }
  };

  const handleToggleStatus = async (sub) => {
    const nextStatus = sub.status === 'suspended' ? 'active' : 'suspended';
    try {
      const res = await api.patch(`/launch-suite/reseller/sub-tenants/${sub._id}`, { status: nextStatus });
      const payload = res.data?.data || {};
      setAccount(payload.account);
      setSummary(payload.summary);
      toast.success(`${sub.companyName} marked ${nextStatus}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  const handleDeleteSub = async (sub) => {
    if (!window.confirm(`Remove sub-account "${sub.companyName}" from your reseller pool?`)) return;
    try {
      const res = await api.delete(`/launch-suite/reseller/sub-tenants/${sub._id}`);
      const payload = res.data?.data || {};
      setAccount(payload.account);
      setSummary(payload.summary);
      toast.success(`${sub.companyName} removed`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete sub-account');
    }
  };

  const subTenants = account?.subTenants || [];

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">
            <FiBriefcase /> White-Label Agency &amp; Reseller Portal
          </h1>
          <p className="pro-hero-sub">
            Manage client sub-accounts, bulk seat pools, white-label branding &amp; monthly margin commissions.
          </p>
        </div>
        <div className="pro-hero-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadData} disabled={loading}>
            <FiRefreshCw /> Refresh
          </button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowAddModal(true)}>
            <FiPlus /> Add Sub-Account
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiUsers /> Client Workspaces</span>
          <div className="pro-kpi-value">{summary.totalSubTenants ?? 0}</div>
          <span className="pro-kpi-sub">{summary.activeSubTenants ?? 0} active / trial</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label"><FiCheckCircle /> Seat Pool Usage</span>
          <div className="pro-kpi-value">{summary.usedSeats ?? 0} / {summary.seatPool ?? 0}</div>
          <span className="pro-kpi-sub">{summary.availableSeats ?? 0} seats available</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Active Client MRR</span>
          <div className="pro-kpi-value">₹{Number(summary.grossMrr || 0).toLocaleString('en-IN')}</div>
          <span className="pro-kpi-sub">Excludes suspended accounts</span>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Est. Monthly Commission</span>
          <div className="pro-kpi-value" style={{ color: '#059669' }}>
            ₹{Number(summary.commissionMonthly || 0).toLocaleString('en-IN')}
          </div>
          <span className="pro-kpi-sub">{summary.marginPercent ?? 0}% reseller margin</span>
        </div>
      </div>

      <div className="pro-grid-main-side">
        <div className="pro-card">
          <h3 style={{ margin: '0 0 12px' }}>Client Sub-Accounts ({subTenants.length})</h3>
          {loading ? (
            <p style={{ color: '#64748b' }}>Loading reseller workspaces...</p>
          ) : subTenants.length === 0 ? (
            <p style={{ color: '#64748b' }}>No client sub-accounts yet. Click “Add Sub-Account” to allocate seats.</p>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Workspace</th>
                    <th>Plan</th>
                    <th>Seats</th>
                    <th>Billing (₹/mo)</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {subTenants.map((sub) => (
                    <tr key={sub._id}>
                      <td>
                        <strong>{sub.companyName}</strong>
                        {sub.contactEmail && <div style={{ fontSize: 12, color: '#64748b' }}>{sub.contactEmail}</div>}
                      </td>
                      <td>{sub.planLabel}</td>
                      <td>{sub.seatsAllocated}</td>
                      <td>₹{Number(sub.monthlyBilling || 0).toLocaleString('en-IN')}</td>
                      <td>
                        <span
                          className={`pro-badge ${
                            sub.status === 'active'
                              ? 'pro-badge-success'
                              : sub.status === 'suspended'
                                ? 'pro-badge-danger'
                                : 'pro-badge-warning'
                          }`}
                        >
                          {sub.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="pro-btn pro-btn-ghost pro-btn-sm"
                            onClick={() => handleToggleStatus(sub)}
                          >
                            {sub.status === 'suspended' ? 'Reactivate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            className="pro-btn pro-btn-danger pro-btn-sm"
                            onClick={() => handleDeleteSub(sub)}
                            aria-label={`Delete ${sub.companyName}`}
                          >
                            <FiTrash2 />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <form className="pro-card" onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Agency White-Label Config</h3>
          <div>
            <label className="pro-label">Agency Name *</label>
            <input
              className="pro-input"
              required
              value={settingsForm.agencyName}
              onChange={(e) => setSettingsForm((f) => ({ ...f, agencyName: e.target.value }))}
            />
          </div>
          <div>
            <label className="pro-label">Custom Portal Domain</label>
            <input
              className="pro-input"
              placeholder="crm.youragency.in"
              value={settingsForm.customDomain}
              onChange={(e) => setSettingsForm((f) => ({ ...f, customDomain: e.target.value }))}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label className="pro-label">Seat Pool</label>
              <input
                type="number"
                min="5"
                className="pro-input"
                value={settingsForm.seatPool}
                onChange={(e) => setSettingsForm((f) => ({ ...f, seatPool: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="pro-label">Margin (%)</label>
              <input
                type="number"
                min="0"
                max="80"
                className="pro-input"
                value={settingsForm.marginPercent}
                onChange={(e) => setSettingsForm((f) => ({ ...f, marginPercent: Number(e.target.value) }))}
              />
            </div>
          </div>
          <div>
            <label className="pro-label">Brand Accent Color</label>
            <input
              type="color"
              className="pro-input"
              style={{ height: 40, padding: 4 }}
              value={settingsForm.brandColor}
              onChange={(e) => setSettingsForm((f) => ({ ...f, brandColor: e.target.value }))}
            />
          </div>
          <button type="submit" className="pro-btn pro-btn-primary" disabled={savingSettings}>
            {savingSettings ? 'Saving...' : 'Save White-Label Settings'}
          </button>
        </form>
      </div>

      {showAddModal && createPortal(
        <div className="pro-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 480 }}>
            <div className="pro-modal-head">
              <h3>Add Client Sub-Account</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowAddModal(false)}>
                <FiX />
              </button>
            </div>
            <form onSubmit={handleAddSub} style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 10 }}>
              <div>
                <label className="pro-label">Client Company Name *</label>
                <input
                  className="pro-input"
                  required
                  value={subForm.companyName}
                  onChange={(e) => setSubForm((f) => ({ ...f, companyName: e.target.value }))}
                />
              </div>
              <div>
                <label className="pro-label">Admin Email</label>
                <input
                  type="email"
                  className="pro-input"
                  value={subForm.contactEmail}
                  onChange={(e) => setSubForm((f) => ({ ...f, contactEmail: e.target.value }))}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="pro-label">Plan Tier</label>
                  <select
                    className="pro-select"
                    value={subForm.planLabel}
                    onChange={(e) => setSubForm((f) => ({ ...f, planLabel: e.target.value }))}
                  >
                    <option value="Starter">Starter</option>
                    <option value="Growth">Growth</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="pro-label">Seats</label>
                  <input
                    type="number"
                    min="1"
                    className="pro-input"
                    value={subForm.seatsAllocated}
                    onChange={(e) => setSubForm((f) => ({ ...f, seatsAllocated: Number(e.target.value) }))}
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="pro-label">Monthly Billing (₹)</label>
                  <input
                    type="number"
                    min="0"
                    className="pro-input"
                    value={subForm.monthlyBilling}
                    onChange={(e) => setSubForm((f) => ({ ...f, monthlyBilling: Number(e.target.value) }))}
                  />
                </div>
                <div>
                  <label className="pro-label">Status</label>
                  <select
                    className="pro-select"
                    value={subForm.status}
                    onChange={(e) => setSubForm((f) => ({ ...f, status: e.target.value }))}
                  >
                    <option value="trial">Trial</option>
                    <option value="active">Active</option>
                  </select>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowAddModal(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary" disabled={addingSub}>
                  {addingSub ? 'Adding...' : 'Create Sub-Account'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
