import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiHome, FiUsers, FiUpload, FiFileText, FiDollarSign, FiLogOut,
  FiCopy, FiCheckCircle, FiSend, FiExternalLink, FiClock, FiX, FiShield,
} from 'react-icons/fi';
import { freelancerService } from '../../services/freelancerService';
import { SERVER_ORIGIN } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../sales/FreelancersHub.css';

// Lightweight CSV / Paste parser (Name, Phone, Email, Company, Value)
const parseLeadText = (text) => {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const rows = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && /^name[,;\t]/i.test(line)) continue; // skip header row
    const parts = line.split(/[,;\t|]/).map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length >= 2) {
      rows.push({
        name: parts[0],
        phone: parts[1] || '',
        email: parts[2] || '',
        company: parts[3] || '',
        value: Number(parts[4]) || 0,
      });
    } else {
      const phoneMatch = line.match(/(\+?\d[\d\s-]{8,14}\d)/);
      if (phoneMatch) {
        const phone = phoneMatch[1].replace(/\s+/g, '');
        const name = line.replace(phoneMatch[1], '').replace(/[-:,]+/g, ' ').trim() || 'Lead';
        rows.push({ name, phone, email: '', company: '', value: 0 });
      }
    }
  }
  return rows;
};

const FreelancerPortal = () => {
  const { logout, user } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [freelancer, setFreelancer] = useState(null);
  const [stats, setStats] = useState({});
  const [leads, setLeads] = useState([]);
  const [masked, setMasked] = useState(false);
  const [search, setSearch] = useState('');

  // Quick Add & Bulk Import
  const [quickLead, setQuickLead] = useState({ name: '', phone: '', email: '', company: '', value: '', notes: '' });
  const [pasteText, setPasteText] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  // Slide Drawer for Lead Update
  const [activeLead, setActiveLead] = useState(null);
  const [updateForm, setUpdateForm] = useState({ status: '', outcome: 'connected', content: '', nextFollowUpDate: '', nextFollowUpTime: '11:00' });
  const [updatingLead, setUpdatingLead] = useState(false);

  // Docs & Bank
  const [docFile, setDocFile] = useState(null);
  const [docCat, setDocCat] = useState('aadhaar');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [bank, setBank] = useState({ bankName: '', accountHolder: '', accountNumber: '', ifscCode: '', upiId: '' });

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [dashRes, leadsRes] = await Promise.all([
        freelancerService.getMyDashboard(),
        freelancerService.getMyLeads({ search }),
      ]);
      if (dashRes.data?.success) {
        setFreelancer(dashRes.data.data.freelancer);
        setStats(dashRes.data.data.stats || {});
        setBank(dashRes.data.data.freelancer.bankDetails || { bankName: '', accountHolder: '', accountNumber: '', ifscCode: '', upiId: '' });
      }
      if (leadsRes.data?.success) {
        setLeads(leadsRes.data.data || []);
        setMasked(Boolean(leadsRes.data.contactMasked));
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to load Freelancer Panel.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    try {
      await freelancerService.addMyLead({ ...quickLead, value: Number(quickLead.value) || 0 });
      setQuickLead({ name: '', phone: '', email: '', company: '', value: '', notes: '' });
      toast.success('Lead added to your account!');
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not add lead.');
    }
  };

  const handleBulkImport = async (rows) => {
    if (!rows.length) return toast.error('No valid leads found. Use format: Name, Phone, Email, Company, Value');
    try {
      setImporting(true);
      const res = await freelancerService.importMyLeads(rows);
      setImportResult(res.data?.summary || null);
      setPasteText('');
      toast.success(res.data?.message || 'Import complete!');
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleCsvFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseLeadText(reader.result);
      handleBulkImport(parsed);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveLeadUpdate = async (e) => {
    e.preventDefault();
    if (!activeLead?._id) return;
    try {
      setUpdatingLead(true);
      const res = await freelancerService.updateMyLead(activeLead._id, updateForm);
      toast.success(res.data?.message || 'Lead updated!');
      setActiveLead(null);
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update lead.');
    } finally {
      setUpdatingLead(false);
    }
  };

  const handleDocUpload = async (e) => {
    e.preventDefault();
    if (!docFile) return;
    try {
      setUploadingDoc(true);
      const fd = new FormData();
      fd.append('document', docFile);
      fd.append('category', docCat);
      fd.append('name', docFile.name);
      await freelancerService.uploadMyDocument(fd);
      setDocFile(null);
      toast.success('Document uploaded for verification!');
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upload failed.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleSaveBank = async (e) => {
    e.preventDefault();
    try {
      await freelancerService.updateMyBankDetails(bank);
      toast.success('Bank / UPI details saved!');
      loadAll();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not save bank details.');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const refUrl = freelancer?.referralCode ? `${window.location.origin}/f/${freelancer.referralCode}` : '';
  const resolveUrl = (url) => (!url ? '#' : /^https?:\/\//i.test(url) ? url : `${SERVER_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`);

  const navItems = [
    { id: 'overview', label: 'Home', icon: FiHome },
    { id: 'leads', label: 'Leads', icon: FiUsers },
    { id: 'import', label: 'Import', icon: FiUpload },
    { id: 'docs', label: 'Docs', icon: FiFileText },
    { id: 'earnings', label: 'Earnings', icon: FiDollarSign },
  ];

  return (
    <div className="flp-shell">
      <header className="flp-topbar">
        <div>
          <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#93c5fd', fontWeight: 700 }}>
            <FiShield style={{ verticalAlign: 'middle' }} /> Freelancer Partner Panel
          </div>
          <strong style={{ fontSize: '19px' }}>{freelancer?.name || user?.name || 'Freelancer'}</strong>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          {freelancer?.kycStatus && (
            <span className={`fl-badge ${freelancer.kycStatus === 'verified' ? 'ok' : freelancer.kycStatus === 'rejected' ? 'bad' : 'warn'}`}>
              KYC: {freelancer.kycStatus}
            </span>
          )}
          <button type="button" className="btn btn-sm btn-secondary" onClick={handleLogout}><FiLogOut /> Logout</button>
        </div>
      </header>

      <main className="flp-container">
        <div className="fl-tabs flp-desktop-tabs">
          {navItems.map((n) => {
            const Icon = n.icon;
            return (
              <button key={n.id} type="button" className={`fl-tab ${tab === n.id ? 'is-active' : ''}`} onClick={() => setTab(n.id)}>
                <Icon size={15} /> {n.label}
              </button>
            );
          })}
        </div>

        {loading && !freelancer ? (
          <div className="flp-panel" style={{ textAlign: 'center', padding: '48px' }}>Loading your workspace...</div>
        ) : (
          <>
            {tab === 'overview' && (
              <>
                <div className="flp-kpis">
                  <div className="flp-kpi"><span>My Leads</span><strong>{stats.totalLeads || 0}</strong></div>
                  <div className="flp-kpi"><span>Imported / Assigned</span><strong>{stats.importedLeads || 0} / {stats.assignedLeads || 0}</strong></div>
                  <div className="flp-kpi"><span>Qualified</span><strong style={{ color: '#059669' }}>{stats.qualifiedLeads || 0}</strong></div>
                  <div className="flp-kpi"><span>Pending Approval</span><strong style={{ color: '#d97706' }}>{stats.pendingApprovals || 0}</strong></div>
                  <div className="flp-kpi"><span>Earned / Due</span><strong style={{ color: '#1d4ed8' }}>{formatCurrency(stats.pendingPayout || 0)}</strong></div>
                </div>

                <div className="flp-panel" style={{ marginBottom: '16px' }}>
                  <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>Your Personal Lead Referral Link</h2>
                  <p style={{ fontSize: '13px', color: '#64748b', margin: '0 0 12px' }}>Share on WhatsApp/Instagram/Facebook — anyone filling this form gets credited automatically to your account!</p>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <code style={{ padding: '9px 12px', borderRadius: '9px', background: '#eff6ff', color: '#1d4ed8', fontWeight: 700, flex: 1, minWidth: '220px', wordBreak: 'break-all' }}>{refUrl}</code>
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => { navigator.clipboard?.writeText(refUrl); toast.success('Referral link copied!'); }}><FiCopy /> Copy Link</button>
                  </div>
                </div>

                {freelancer?.ndaContract?.publicToken && freelancer.ndaContract.status !== 'signed' && (
                  <div className="flp-panel" style={{ background: '#fef3c7', borderColor: '#f59e0b' }}>
                    <strong>Action Required: Please sign your Freelancer NDA &amp; Agreement</strong>
                    <div style={{ marginTop: '10px' }}>
                      <a href={`/contract/${freelancer.ndaContract.publicToken}`} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}><FiExternalLink /> Review &amp; Sign NDA</a>
                    </div>
                  </div>
                )}
              </>
            )}

            {tab === 'leads' && (
              <div className="flp-panel">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '14px' }}>
                  <h2 style={{ margin: 0, fontSize: '17px' }}>My Leads ({leads.length})</h2>
                  <input className="form-input" style={{ maxWidth: '260px' }} placeholder="Search leads..." value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                {masked && (
                  <div style={{ padding: '8px 12px', borderRadius: '9px', background: '#eff6ff', color: '#1d4ed8', fontSize: '12px', fontWeight: 600, marginBottom: '12px' }}>
                    Privacy Protection Active: Phone/Email numbers are masked by Admin policy.
                  </div>
                )}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {leads.length ? leads.map((lead) => (
                    <div key={lead._id} className="fl-row" style={{ cursor: 'pointer' }} onClick={() => {
                      setActiveLead(lead);
                      setUpdateForm({ status: lead.status || 'contacted', outcome: 'connected', content: '', nextFollowUpDate: '', nextFollowUpTime: '11:00' });
                    }}>
                      <div>
                        <strong>{lead.name}</strong> {lead.company ? <span style={{ color: '#64748b' }}>• {lead.company}</span> : null}
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{lead.phone || '—'} {lead.email ? `• ${lead.email}` : ''}</div>
                        {lead.lastRemark?.content && <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px' }}>Remark: {lead.lastRemark.content}</div>}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className={`fl-badge ${lead.status === 'qualified' || lead.status === 'converted' ? 'ok' : lead.status === 'lost' ? 'bad' : 'info'}`}>{lead.status}</span>
                        {lead.freelancerCommissionStatus !== 'none' && (
                          <span className={`fl-badge ${lead.freelancerCommissionStatus === 'approved' ? 'ok' : lead.freelancerCommissionStatus === 'rejected' ? 'bad' : 'warn'}`}>
                            {lead.freelancerCommissionStatus.replace(/_/g, ' ')}
                          </span>
                        )}
                        <button type="button" className="btn btn-sm btn-primary"><FiClock /> Update</button>
                      </div>
                    </div>
                  )) : <p style={{ color: '#64748b' }}>No leads yet. Import your own data or wait for admin assignment.</p>}
                </div>
              </div>
            )}

            {tab === 'import' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <form className="flp-panel" onSubmit={handleQuickAdd} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <h2 style={{ margin: 0, fontSize: '16px' }}>Quick Add Single Lead</h2>
                  <input className="form-input" required placeholder="Lead Name *" value={quickLead.name} onChange={(e) => setQuickLead({ ...quickLead, name: e.target.value })} />
                  <input className="form-input" required placeholder="Phone Number *" value={quickLead.phone} onChange={(e) => setQuickLead({ ...quickLead, phone: e.target.value })} />
                  <input className="form-input" type="email" placeholder="Email (optional)" value={quickLead.email} onChange={(e) => setQuickLead({ ...quickLead, email: e.target.value })} />
                  <input className="form-input" placeholder="Company" value={quickLead.company} onChange={(e) => setQuickLead({ ...quickLead, company: e.target.value })} />
                  <input className="form-input" type="number" min="0" placeholder="Estimated Deal Value (₹)" value={quickLead.value} onChange={(e) => setQuickLead({ ...quickLead, value: e.target.value })} />
                  <textarea className="form-textarea" rows={2} placeholder="Notes / Requirement" value={quickLead.notes} onChange={(e) => setQuickLead({ ...quickLead, notes: e.target.value })} />
                  <button type="submit" className="btn btn-primary"><FiSend /> Submit Lead</button>
                </form>

                <div className="flp-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h2 style={{ margin: 0, fontSize: '16px' }}>Bulk CSV / WhatsApp Notes Import</h2>
                  <p style={{ margin: 0, fontSize: '12.5px', color: '#64748b' }}>Duplicates already in the CRM are automatically skipped to protect credit.</p>
                  <label className="btn btn-outline" style={{ width: 'fit-content', cursor: 'pointer' }}>
                    <FiUpload /> Upload CSV File
                    <input type="file" accept=".csv,.txt" hidden onChange={handleCsvFile} />
                  </label>
                  <textarea
                    className="form-textarea"
                    rows={6}
                    placeholder={'Paste rows (Name, Phone, Email, Company, Value) or WhatsApp lines:\nRahul Sharma, 9876543210, rahul@mail.com, Acme, 25000\nPriya 9123456789'}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                  />
                  <button type="button" className="btn btn-primary" disabled={importing || !pasteText.trim()} onClick={() => handleBulkImport(parseLeadText(pasteText))}>
                    {importing ? 'Importing...' : 'Import Pasted Leads'}
                  </button>
                  {importResult && (
                    <div className="fl-card" style={{ fontSize: '13px' }}>
                      <FiCheckCircle color="#059669" /> Imported: <strong>{importResult.imported}</strong> • Duplicates Skipped: <strong>{importResult.duplicates}</strong> • Invalid: <strong>{importResult.invalid}</strong>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'docs' && (
              <div className="flp-panel">
                <h2 style={{ margin: '0 0 12px', fontSize: '17px' }}>My KYC Documents &amp; Agreement</h2>
                <form onSubmit={handleDocUpload} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '18px' }}>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
                  <select className="form-select" value={docCat} onChange={(e) => setDocCat(e.target.value)} style={{ width: '160px' }}>
                    <option value="aadhaar">Aadhaar Card</option>
                    <option value="pan">PAN Card</option>
                    <option value="bank_proof">Bank Proof / Cheque</option>
                    <option value="photo">Photo</option>
                    <option value="invoice">Invoice / Bill</option>
                    <option value="work_proof">Work Proof</option>
                  </select>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={uploadingDoc || !docFile}><FiUpload /> {uploadingDoc ? 'Uploading...' : 'Upload'}</button>
                </form>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {(freelancer?.documents || []).map((doc) => (
                    <div key={doc._id} className="fl-row">
                      <div>
                        <strong>{doc.name}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{doc.category.toUpperCase()} • Uploaded {formatDate(doc.uploadedAt)}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <span className={`fl-badge ${doc.status === 'verified' ? 'ok' : doc.status === 'rejected' ? 'bad' : 'warn'}`}>{doc.status}</span>
                        <a href={resolveUrl(doc.url)} target="_blank" rel="noreferrer" className="btn btn-sm btn-secondary" style={{ textDecoration: 'none' }}>View</a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'earnings' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="flp-panel">
                  <h2 style={{ margin: '0 0 12px', fontSize: '16px' }}>Earnings Summary</h2>
                  <div className="flp-kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                    <div className="flp-kpi"><span>Earned</span><strong>{formatCurrency(stats.commissionEarned || 0)}</strong></div>
                    <div className="flp-kpi"><span>Paid</span><strong style={{ color: '#059669' }}>{formatCurrency(stats.commissionPaid || 0)}</strong></div>
                    <div className="flp-kpi"><span>Pending</span><strong style={{ color: '#d97706' }}>{formatCurrency(stats.pendingPayout || 0)}</strong></div>
                  </div>
                  <h3 style={{ fontSize: '14px' }}>Payout History</h3>
                  {(freelancer?.payouts || []).length ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {freelancer.payouts.map((p, i) => (
                        <div key={i} className="fl-row">
                          <span><strong>{formatCurrency(p.amount)}</strong> • {p.method} {p.reference ? `• Ref: ${p.reference}` : ''}</span>
                          <small>{formatDate(p.paidAt)}</small>
                        </div>
                      ))}
                    </div>
                  ) : <p style={{ color: '#64748b' }}>No payouts yet.</p>}
                </div>

                <form className="flp-panel" onSubmit={handleSaveBank} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <h2 style={{ margin: 0, fontSize: '16px' }}>Bank &amp; UPI Payout Details</h2>
                  <input className="form-input" placeholder="UPI ID (e.g. name@okaxis)" value={bank.upiId || ''} onChange={(e) => setBank({ ...bank, upiId: e.target.value })} />
                  <input className="form-input" placeholder="Account Holder Name" value={bank.accountHolder || ''} onChange={(e) => setBank({ ...bank, accountHolder: e.target.value })} />
                  <input className="form-input" placeholder="Bank Name" value={bank.bankName || ''} onChange={(e) => setBank({ ...bank, bankName: e.target.value })} />
                  <input className="form-input" placeholder="Account Number" value={bank.accountNumber || ''} onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })} />
                  <input className="form-input" placeholder="IFSC Code" value={bank.ifscCode || ''} onChange={(e) => setBank({ ...bank, ifscCode: e.target.value.toUpperCase() })} />
                  <button type="submit" className="btn btn-primary">Save Payout Details</button>
                </form>
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="flp-mobile-nav">
        {navItems.map((n) => {
          const Icon = n.icon;
          return (
            <button key={n.id} type="button" className={tab === n.id ? 'is-active' : ''} onClick={() => setTab(n.id)}>
              <Icon size={18} />
              <span>{n.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Lead Remark / Follow-up Slide Drawer */}
      {activeLead && (
        <div className="fl-drawer-backdrop" onClick={() => setActiveLead(null)}>
          <aside className="fl-drawer" style={{ width: 'min(460px, 100vw)' }} onClick={(e) => e.stopPropagation()}>
            <div className="fl-drawer-head">
              <div>
                <h2 style={{ margin: 0 }}>{activeLead.name}</h2>
                <div style={{ fontSize: '12.5px', color: '#64748b' }}>{activeLead.phone || '—'}</div>
              </div>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setActiveLead(null)}><FiX /></button>
            </div>
            <form className="fl-drawer-body" onSubmit={handleSaveLeadUpdate}>
              <div className="fl-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <label style={{ fontSize: '11.5px', fontWeight: 700 }}>LEAD STATUS</label>
                <select className="form-select" value={updateForm.status} onChange={(e) => setUpdateForm({ ...updateForm, status: e.target.value })}>
                  <option value="new">New</option>
                  <option value="contacted">Contacted</option>
                  <option value="qualified">Qualified (Requests Commission Approval)</option>
                  <option value="lost">Lost</option>
                </select>
                <label style={{ fontSize: '11.5px', fontWeight: 700 }}>CALL OUTCOME</label>
                <select className="form-select" value={updateForm.outcome} onChange={(e) => setUpdateForm({ ...updateForm, outcome: e.target.value })}>
                  <option value="connected">Call Connected</option>
                  <option value="no_answer">No Answer</option>
                  <option value="callback">Callback Requested</option>
                  <option value="interested">Interested</option>
                  <option value="not_interested">Not Interested</option>
                </select>
                <label style={{ fontSize: '11.5px', fontWeight: 700 }}>REMARK</label>
                <textarea className="form-textarea" rows={3} placeholder="Write call notes..." value={updateForm.content} onChange={(e) => setUpdateForm({ ...updateForm, content: e.target.value })} />
                <div className="fl-grid-2">
                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: 700 }}>NEXT FOLLOW-UP</label>
                    <input className="form-input" type="date" value={updateForm.nextFollowUpDate} onChange={(e) => setUpdateForm({ ...updateForm, nextFollowUpDate: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ fontSize: '11.5px', fontWeight: 700 }}>TIME</label>
                    <input className="form-input" type="time" value={updateForm.nextFollowUpTime} onChange={(e) => setUpdateForm({ ...updateForm, nextFollowUpTime: e.target.value })} />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" disabled={updatingLead}>{updatingLead ? 'Saving...' : 'Save Update'}</button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
};

export default FreelancerPortal;
