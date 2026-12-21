import { useCallback, useEffect, useState } from 'react';
import {
  FiPlus, FiUsers, FiCheckCircle, FiXCircle, FiShield, FiDollarSign,
  FiFileText, FiCopy, FiExternalLink, FiKey, FiTrash2, FiUpload, FiX, FiClock,
} from 'react-icons/fi';
import { freelancerService } from '../../services/freelancerService';
import { SERVER_ORIGIN } from '../../services/api';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import Modal from '../../components/common/Modal';
import Loader from '../../components/common/Loader';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';
import './FreelancersHub.css';

const FreelancersHub = () => {
  const [tab, setTab] = useState('directory');
  const [freelancers, setFreelancers] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [summary, setSummary] = useState({ totalFreelancers: 0, activeCount: 0, pendingKycCount: 0, pendingApprovalsCount: 0, totalEarned: 0, totalPaid: 0, totalPending: 0 });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '', kycStatus: '' });

  // Add Freelancer modal
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [newForm, setNewForm] = useState({
    name: '', email: '', phone: '', city: '', skills: '',
    commissionModel: 'per_qualified', commissionRate: 100, maskContacts: true, password: '',
  });
  const [createdCreds, setCreatedCreds] = useState(null);

  // Selected Freelancer 360 Drawer
  const [detail, setDetail] = useState(null);
  const [docFile, setDocFile] = useState(null);
  const [docCat, setDocCat] = useState('agreement');
  const [payoutForm, setPayoutForm] = useState({ amount: '', method: 'upi', reference: '', notes: '' });
  const [overrideAmount, setOverrideAmount] = useState({});

  const loadHub = useCallback(async () => {
    try {
      setLoading(true);
      const [flRes, appRes] = await Promise.all([
        freelancerService.getFreelancers(filters),
        freelancerService.getPendingApprovals(),
      ]);
      if (flRes.data?.success) {
        setFreelancers(flRes.data.data || []);
        if (flRes.data.summary) setSummary(flRes.data.summary);
      }
      if (appRes.data?.success) setApprovals(appRes.data.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load freelancers.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(loadHub, filters.search ? 300 : 0);
    return () => clearTimeout(t);
  }, [loadHub, filters.search]);

  const openDetail = async (id) => {
    try {
      const res = await freelancerService.getFreelancer(id);
      if (res.data?.success) setDetail(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load profile.');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await freelancerService.createFreelancer(newForm);
      setCreatedCreds(res.data?.credentials || null);
      setAddOpen(false);
      setNewForm({ name: '', email: '', phone: '', city: '', skills: '', commissionModel: 'per_qualified', commissionRate: 100, maskContacts: true, password: '' });
      toast.success('Freelancer account created!');
      loadHub();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not create freelancer.');
    } finally {
      setSaving(false);
    }
  };

  const handleReviewCommission = async (leadId, action) => {
    try {
      const amt = overrideAmount[leadId];
      const res = await freelancerService.reviewCommission(leadId, action, amt);
      toast.success(res.data?.message || 'Commission reviewed.');
      await loadHub();
      if (detail?._id) await openDetail(detail._id);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to review commission.');
    }
  };

  const handleVerifyDoc = async (freelancerId, docId, status) => {
    try {
      await freelancerService.verifyDocument(freelancerId, docId, status);
      toast.success(`Document marked ${status}!`);
      await openDetail(freelancerId);
      loadHub();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to verify document.');
    }
  };

  const handleAdminUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile || !detail?._id) return;
    try {
      const fd = new FormData();
      fd.append('document', docFile);
      fd.append('category', docCat);
      fd.append('name', docFile.name);
      fd.append('status', 'verified');
      await freelancerService.uploadDocument(detail._id, fd);
      setDocFile(null);
      toast.success('Document uploaded!');
      await openDetail(detail._id);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upload failed.');
    }
  };

  const handleCreateNda = async (id) => {
    try {
      const res = await freelancerService.createNda(id);
      const fullUrl = `${window.location.origin}${res.data.sharePath}`;
      try { await navigator.clipboard.writeText(fullUrl); } catch { /* ignore */ }
      toast.success('NDA e-Sign link generated & copied!');
      await openDetail(id);
      loadHub();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate NDA.');
    }
  };

  const handlePayout = async (e) => {
    e.preventDefault();
    if (!detail?._id) return;
    try {
      await freelancerService.recordPayout(detail._id, { ...payoutForm, amount: Number(payoutForm.amount) });
      setPayoutForm({ amount: '', method: 'upi', reference: '', notes: '' });
      toast.success('Payout recorded!');
      await openDetail(detail._id);
      loadHub();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record payout.');
    }
  };

  const handleResetPassword = async (id) => {
    try {
      const res = await freelancerService.resetPassword(id);
      setCreatedCreds(res.data?.credentials || null);
      toast.success('Temporary password generated!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Reset failed.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Remove this freelancer and deactivate their login?')) return;
    try {
      await freelancerService.deleteFreelancer(id);
      setDetail(null);
      toast.success('Freelancer removed.');
      loadHub();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const resolveUrl = (url) => (!url ? '#' : /^https?:\/\//i.test(url) ? url : `${SERVER_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`);

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Freelancers Hub</h1>
          <p className="page-subtitle">Manage external callers &amp; partners — isolated login, lead assignment, KYC verification, NDA e-Sign &amp; commission payouts</p>
        </div>
        <button className="btn btn-primary" onClick={() => setAddOpen(true)}><FiPlus /> Add Freelancer</button>
      </div>

      {/* KPI Strip */}
      <div className="workspace-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '14px', marginBottom: '18px' }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>FREELANCERS (ACTIVE)</div>
          <div style={{ fontSize: '23px', fontWeight: 800, color: '#111827' }}>{summary.activeCount} / {summary.totalFreelancers}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>PENDING KYC</div>
          <div style={{ fontSize: '23px', fontWeight: 800, color: '#d97706' }}>{summary.pendingKycCount}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>COMMISSION APPROVALS</div>
          <div style={{ fontSize: '23px', fontWeight: 800, color: '#2563eb' }}>{summary.pendingApprovalsCount}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '16px 20px' }}>
          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#6b7280' }}>PENDING PAYOUT</div>
          <div style={{ fontSize: '23px', fontWeight: 800, color: '#059669' }}>{formatCurrency(summary.totalPending || 0)}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="fl-tabs">
        <button type="button" className={`fl-tab ${tab === 'directory' ? 'is-active' : ''}`} onClick={() => setTab('directory')}><FiUsers /> Directory ({freelancers.length})</button>
        <button type="button" className={`fl-tab ${tab === 'approvals' ? 'is-active' : ''}`} onClick={() => setTab('approvals')}><FiClock /> Approval Queue ({approvals.length})</button>
        <button type="button" className={`fl-tab ${tab === 'kyc' ? 'is-active' : ''}`} onClick={() => setTab('kyc')}><FiShield /> KYC Queue ({freelancers.filter((f) => f.kycStatus === 'pending' || f.pendingDocsCount > 0).length})</button>
      </div>

      {tab === 'directory' && (
        <>
          <SalesFilterBar
            searchValue={filters.search}
            onSearchChange={(val) => setFilters((p) => ({ ...p, search: val }))}
            searchPlaceholder="Search freelancer name, phone, email, referral code..."
            quickFilters={[
              { id: 'all', label: 'All', count: summary.totalFreelancers, active: !filters.status && !filters.kycStatus, onClick: () => setFilters({ ...filters, status: '', kycStatus: '' }) },
              { id: 'active', label: 'Active', tone: 'success', active: filters.status === 'active', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'active' ? '' : 'active' })) },
              { id: 'pending_kyc', label: 'Pending KYC', tone: 'warning', active: filters.status === 'pending_kyc', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'pending_kyc' ? '' : 'pending_kyc' })) },
              { id: 'blocked', label: 'Blocked', tone: 'danger', active: filters.status === 'blocked', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'blocked' ? '' : 'blocked' })) },
            ]}
            onClearAll={() => setFilters({ search: '', status: '', kycStatus: '' })}
            totalCount={freelancers.length}
            resultLabel="freelancers"
          />

          {loading ? <Loader /> : (
            <div className="table-container-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Freelancer</th>
                    <th>Referral Link</th>
                    <th>Commission</th>
                    <th>Leads (Imp / Total / Qual)</th>
                    <th>KYC &amp; Status</th>
                    <th>Earned / Due</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {freelancers.length ? freelancers.map((f) => (
                    <tr key={f._id} style={{ cursor: 'pointer' }} onClick={() => openDetail(f._id)}>
                      <td>
                        <strong>{f.name}</strong>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{f.email} {f.phone ? `• ${f.phone}` : ''}</div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => {
                            navigator.clipboard?.writeText(`${window.location.origin}/f/${f.referralCode}`);
                            toast.success('Referral capture link copied!');
                          }}
                        >
                          <FiCopy size={12} /> /f/{f.referralCode}
                        </button>
                      </td>
                      <td style={{ fontSize: '12.5px' }}>
                        <strong>{f.commissionModel === 'percentage' ? `${f.commissionRate}%` : formatCurrency(f.commissionRate)}</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{String(f.commissionModel).replace(/_/g, ' ')}</div>
                      </td>
                      <td style={{ fontSize: '12.5px' }}>
                        {f.stats?.importedLeads || 0} / <strong>{f.stats?.totalLeads || 0}</strong> / <span style={{ color: '#059669', fontWeight: 700 }}>{f.stats?.qualifiedLeads || 0}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                          <span className={`fl-badge ${f.status === 'active' ? 'ok' : f.status === 'blocked' ? 'bad' : 'warn'}`}>{String(f.status).replace(/_/g, ' ')}</span>
                          <span className={`fl-badge ${f.kycStatus === 'verified' ? 'ok' : f.kycStatus === 'rejected' ? 'bad' : 'info'}`}>KYC: {f.kycStatus}</span>
                        </div>
                      </td>
                      <td style={{ fontSize: '12.5px' }}>
                        <div>Earned: <strong>{formatCurrency(f.commissionEarned || 0)}</strong></div>
                        <div style={{ color: f.pendingPayout > 0 ? '#d97706' : '#64748b' }}>Due: <strong>{formatCurrency(f.pendingPayout || 0)}</strong></div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => openDetail(f._id)}>Manage</button>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No freelancers yet. Click &quot;Add Freelancer&quot; to onboard one with an isolated login portal.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'approvals' && (
        <div className="fl-card">
          <h3 style={{ margin: '0 0 12px' }}>Pending Commission Approvals ({approvals.length})</h3>
          {approvals.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {approvals.map((lead) => (
                <div key={lead._id} className="fl-row">
                  <div>
                    <strong>{lead.name}</strong> {lead.company ? `(${lead.company})` : ''}
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Freelancer: <strong>{lead.freelancerId?.name}</strong> • Status: {lead.status} • Value: {formatCurrency(lead.value || 0)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                    <input
                      type="number"
                      className="form-input"
                      style={{ width: '110px', padding: '6px 8px' }}
                      placeholder="Amount"
                      value={overrideAmount[lead._id] ?? lead.suggestedCommission ?? 0}
                      onChange={(e) => setOverrideAmount({ ...overrideAmount, [lead._id]: e.target.value })}
                    />
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => handleReviewCommission(lead._id, 'approve')}><FiCheckCircle /> Approve</button>
                    <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626' }} onClick={() => handleReviewCommission(lead._id, 'reject')}><FiXCircle /> Reject</button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No pending commission approvals. When a freelancer marks a lead Qualified, it appears here for verification before payout credit.</p>
          )}
        </div>
      )}

      {tab === 'kyc' && (
        <div className="fl-card">
          <h3 style={{ margin: '0 0 12px' }}>KYC Document Verification Queue</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {freelancers.filter((f) => f.kycStatus === 'pending' || f.pendingDocsCount > 0).map((f) => (
              <div key={f._id} className="fl-row">
                <div>
                  <strong>{f.name}</strong> — {f.email}
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Pending Docs: {f.pendingDocsCount} • KYC Status: {f.kycStatus}</div>
                </div>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => openDetail(f._id)}>Review Docs</button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Freelancer Modal */}
      <Modal isOpen={addOpen} onClose={() => setAddOpen(false)} title="Onboard New Freelancer">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="fl-grid-2">
            <input className="form-input" required placeholder="Full Name *" value={newForm.name} onChange={(e) => setNewForm({ ...newForm, name: e.target.value })} />
            <input className="form-input" required type="email" placeholder="Login Email *" value={newForm.email} onChange={(e) => setNewForm({ ...newForm, email: e.target.value })} />
            <input className="form-input" placeholder="Phone" value={newForm.phone} onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })} />
            <input className="form-input" placeholder="City" value={newForm.city} onChange={(e) => setNewForm({ ...newForm, city: e.target.value })} />
            <select className="form-select" value={newForm.commissionModel} onChange={(e) => setNewForm({ ...newForm, commissionModel: e.target.value })}>
              <option value="per_qualified">Per Qualified Lead (₹)</option>
              <option value="percentage">% of Deal Won</option>
              <option value="fixed_retainer">Fixed Retainer (₹)</option>
            </select>
            <input className="form-input" type="number" min="0" placeholder="Rate (₹ or %)" value={newForm.commissionRate} onChange={(e) => setNewForm({ ...newForm, commissionRate: e.target.value })} />
          </div>
          <input className="form-input" placeholder="Skills (comma-separated, e.g. Calling, Real Estate, Meta Ads)" value={newForm.skills} onChange={(e) => setNewForm({ ...newForm, skills: e.target.value })} />
          <input className="form-input" placeholder="Initial Password (leave empty to auto-generate)" value={newForm.password} onChange={(e) => setNewForm({ ...newForm, password: e.target.value })} />
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600 }}>
            <input type="checkbox" checked={newForm.maskContacts} onChange={(e) => setNewForm({ ...newForm, maskContacts: e.target.checked })} />
            Mask lead phone &amp; email for this freelancer (Anti-data-theft)
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create Account'}</button>
          </div>
        </form>
      </Modal>

      {/* One-time Credentials Popup */}
      <Modal isOpen={Boolean(createdCreds)} onClose={() => setCreatedCreds(null)} title="Freelancer Login Credentials">
        {createdCreds && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>Share these credentials with the freelancer. Logging in redirects them straight to their isolated <strong>/freelancer</strong> panel.</p>
            <div className="fl-card" style={{ fontFamily: 'monospace', fontSize: '14px' }}>
              <div><strong>Email:</strong> {createdCreds.email}</div>
              <div><strong>Password:</strong> {createdCreds.temporaryPassword}</div>
              <div><strong>Portal:</strong> {window.location.origin}/login</div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                navigator.clipboard?.writeText(`Portal: ${window.location.origin}/login\nEmail: ${createdCreds.email}\nPassword: ${createdCreds.temporaryPassword}`);
                toast.success('Credentials copied!');
              }}
            >
              <FiCopy /> Copy Login Details
            </button>
          </div>
        )}
      </Modal>

      {/* Freelancer 360 Management Drawer */}
      {detail && (
        <div className="fl-drawer-backdrop" onClick={() => setDetail(null)}>
          <aside className="fl-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="fl-drawer-head">
              <div>
                <h2 style={{ margin: 0 }}>{detail.name}</h2>
                <div style={{ fontSize: '12.5px', color: '#64748b' }}>{detail.email} • Code: <code>{detail.referralCode}</code></div>
              </div>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setDetail(null)}><FiX /></button>
            </div>
            <div className="fl-drawer-body">
              <div className="fl-card">
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm btn-primary" onClick={() => handleCreateNda(detail._id)}><FiFileText /> {detail.ndaContract ? 'Regenerate NDA' : 'Generate NDA e-Sign'}</button>
                  {detail.ndaContract?.publicToken && (
                    <a href={`/contract/${detail.ndaContract.publicToken}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline" style={{ textDecoration: 'none' }}><FiExternalLink /> Open NDA ({detail.ndaContract.status})</a>
                  )}
                  <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleResetPassword(detail._id)}><FiKey /> Reset Password</button>
                  <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626' }} onClick={() => handleDelete(detail._id)}><FiTrash2 /> Remove</button>
                </div>
              </div>

              {/* Documents & KYC */}
              <div className="fl-card">
                <h3 style={{ margin: '0 0 10px', fontSize: '14px' }}>Documents &amp; KYC ({detail.documents?.length || 0})</h3>
                <form onSubmit={handleAdminUploadDoc} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <input type="file" onChange={(e) => setDocFile(e.target.files?.[0] || null)} style={{ flex: 1, minWidth: '150px' }} />
                  <select className="form-select" value={docCat} onChange={(e) => setDocCat(e.target.value)} style={{ width: '130px' }}>
                    {['agreement', 'aadhaar', 'pan', 'bank_proof', 'invoice', 'work_proof', 'other'].map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
                  </select>
                  <button type="submit" className="btn btn-sm btn-primary" disabled={!docFile}><FiUpload /> Upload</button>
                </form>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(detail.documents || []).map((doc) => (
                    <div key={doc._id} className="fl-row">
                      <div>
                        <strong style={{ fontSize: '13px' }}>{doc.name}</strong>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{doc.category.toUpperCase()} • {doc.status}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                        <a href={resolveUrl(doc.url)} target="_blank" rel="noreferrer" className="btn btn-sm btn-secondary" style={{ textDecoration: 'none' }}>View</a>
                        {doc.status !== 'verified' && <button type="button" className="btn btn-sm btn-primary" onClick={() => handleVerifyDoc(detail._id, doc._id, 'verified')}>Verify</button>}
                        {doc.status !== 'rejected' && <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626' }} onClick={() => handleVerifyDoc(detail._id, doc._id, 'rejected')}>Reject</button>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payouts */}
              <div className="fl-card">
                <h3 style={{ margin: '0 0 10px', fontSize: '14px' }}>
                  Commission Ledger — Earned: {formatCurrency(detail.commissionEarned || 0)} • Paid: {formatCurrency(detail.commissionPaid || 0)} • Due: {formatCurrency(Math.max(0, (detail.commissionEarned || 0) - (detail.commissionPaid || 0)))}
                </h3>
                <form onSubmit={handlePayout} className="fl-grid-2" style={{ marginBottom: '12px' }}>
                  <input className="form-input" type="number" min="1" required placeholder="Payout Amount (₹)" value={payoutForm.amount} onChange={(e) => setPayoutForm({ ...payoutForm, amount: e.target.value })} />
                  <select className="form-select" value={payoutForm.method} onChange={(e) => setPayoutForm({ ...payoutForm, method: e.target.value })}>
                    <option value="upi">UPI ({detail.bankDetails?.upiId || '—'})</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                  </select>
                  <input className="form-input" placeholder="UTR / Ref No." value={payoutForm.reference} onChange={(e) => setPayoutForm({ ...payoutForm, reference: e.target.value })} />
                  <button type="submit" className="btn btn-primary btn-sm"><FiDollarSign /> Record Payout</button>
                </form>
                {(detail.payouts || []).map((p, idx) => (
                  <div key={idx} className="fl-row" style={{ marginBottom: '6px' }}>
                    <span><strong>{formatCurrency(p.amount)}</strong> • {p.method} {p.reference ? `(${p.reference})` : ''}</span>
                    <small style={{ color: 'var(--text-muted)' }}>{formatDate(p.paidAt)}</small>
                  </div>
                ))}
              </div>

              {/* Assigned / Imported Leads */}
              <div className="fl-card">
                <h3 style={{ margin: '0 0 10px', fontSize: '14px' }}>Leads ({detail.leads?.length || 0})</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {(detail.leads || []).slice(0, 20).map((l) => (
                    <div key={l._id} className="fl-row">
                      <div>
                        <strong>{l.name}</strong>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>{l.status} • {l.source} • Commission: {l.freelancerCommissionStatus}</div>
                      </div>
                      <span className="fl-badge info">{formatCurrency(l.value || 0)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};

export default FreelancersHub;
