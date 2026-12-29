import Draft from './FollowUpDraft';
import { customerEvents } from '../../utils/salesActions.mjs';
import { accountSummary, totals } from '../../utils/salesBoard.mjs';
import '../../components/Sales/LeadKanban.css';
import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  FiPhone,
  FiMail,
  FiEdit,
  FiCalendar,
  FiPlus,
  FiBriefcase,
  FiGlobe,
  FiTrash2,
  FiArrowLeft,
  FiDollarSign,
  FiBox,
  FiFileText,
  FiUpload,
  FiDownload,
  FiCheckCircle,
  FiMapPin,
  FiCreditCard,
  FiLayers,
  FiShare2,
} from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { enterpriseService } from '../../services/enterpriseService';
import { SERVER_ORIGIN } from '../../services/api';
import ScheduleFollowUpModal from '../../components/Sales/ScheduleFollowUpModal';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/sales/lead-details.css';
import './ClientDetails.css';

const ASSET_CATEGORIES = ['domain', 'hosting', 'website', 'app', 'software', 'license', 'design', 'credentials', 'hardware', 'other'];
const ASSET_STATUSES = ['active', 'pending', 'delivered', 'expiring', 'expired', 'retired'];
const DOC_CATEGORIES = ['agreement', 'kyc', 'gst', 'proposal', 'invoice', 'design', 'general'];

const ClientDetails = () => {
  const { id } = useParams();
  return <ClientProfile key={id} id={id} />;
};

function ClientProfile({ id }) {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('overview');
  const [term, setTerm] = useState('');
  const [kind, setKind] = useState('All');
  const [limit, setLimit] = useState(10);
  const [client, setClient] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);

  // Notes
  const [noteContent, setNoteContent] = useState('');
  const [addingNote, setAddingNote] = useState(false);

  // Inline Contact Modal
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactForm, setContactForm] = useState({ name: '', email: '', phone: '', designation: '' });
  const [savingContact, setSavingContact] = useState(false);

  // Record Payment Modal
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    invoiceId: '',
    amount: '',
    method: 'bank_transfer',
    reference: '',
    paidAt: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [savingPayment, setSavingPayment] = useState(false);

  // Assets Modal
  const [assetModal, setAssetModal] = useState({ open: false, editing: null });
  const [assetForm, setAssetForm] = useState({
    name: '',
    category: 'website',
    identifier: '',
    status: 'active',
    value: '',
    deliveredAt: '',
    renewalDate: '',
    notes: '',
  });
  const [savingAsset, setSavingAsset] = useState(false);

  // Document Upload
  const [docFile, setDocFile] = useState(null);
  const [docCategory, setDocCategory] = useState('agreement');
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);

  const handleSharePortal = async () => {
    try {
      setPortalBusy(true);
      const res = await enterpriseService.generateClientPortalLink(id, { expiresInDays: 90 });
      const portalPath = res.data?.data?.portalPath;
      if (portalPath) {
        const fullUrl = `${window.location.origin}${portalPath}`;
        try {
          await navigator.clipboard.writeText(fullUrl);
          toast.success('Client Self-Service Portal link copied to clipboard!');
        } catch {
          toast.success(`Portal ready: ${fullUrl}`);
        }
        window.open(portalPath, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not generate portal link');
    } finally {
      setPortalBusy(false);
    }
  };

  const fetchClient = useCallback(async () => {
    try {
      setLoading(true);
      const res = await salesService.getClient(id);
      if (res.data?.success) setClient(res.data.data);
    } catch (error) {
      console.error('Error fetching client:', error);
      toast.error(error?.response?.data?.message || 'Failed to load client details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchClient();
  }, [fetchClient]);

  const handleAddNote = async () => {
    if (!noteContent.trim()) return;
    try {
      setAddingNote(true);
      await salesService.addClientNote(id, noteContent);
      setNoteContent('');
      toast.success('Note added.');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add note');
    } finally {
      setAddingNote(false);
    }
  };

  const handleSaveContact = async (e) => {
    e.preventDefault();
    if (!contactForm.name.trim()) return;
    try {
      setSavingContact(true);
      await salesService.addContact(id, contactForm);
      setContactForm({ name: '', email: '', phone: '', designation: '' });
      setShowContactModal(false);
      toast.success('Contact person added!');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add contact');
    } finally {
      setSavingContact(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    const amountNum = Number(paymentForm.amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      toast.error('Enter a valid amount greater than 0.');
      return;
    }
    try {
      setSavingPayment(true);
      await salesService.recordClientPayment(id, {
        invoiceId: paymentForm.invoiceId || undefined,
        amount: amountNum,
        method: paymentForm.method,
        reference: paymentForm.reference,
        paidAt: paymentForm.paidAt,
        notes: paymentForm.notes,
      });
      setShowPaymentModal(false);
      setPaymentForm({
        invoiceId: '',
        amount: '',
        method: 'bank_transfer',
        reference: '',
        paidAt: new Date().toISOString().slice(0, 10),
        notes: '',
      });
      toast.success('Payment recorded & balance updated!');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const openAddAsset = () => {
    setAssetForm({ name: '', category: 'website', identifier: '', status: 'active', value: '', deliveredAt: '', renewalDate: '', notes: '' });
    setAssetModal({ open: true, editing: null });
  };

  const openEditAsset = (asset) => {
    setAssetForm({
      name: asset.name || '',
      category: asset.category || 'other',
      identifier: asset.identifier || '',
      status: asset.status || 'active',
      value: asset.value ?? '',
      deliveredAt: asset.deliveredAt ? String(asset.deliveredAt).slice(0, 10) : '',
      renewalDate: asset.renewalDate ? String(asset.renewalDate).slice(0, 10) : '',
      notes: asset.notes || '',
    });
    setAssetModal({ open: true, editing: asset });
  };

  const handleSaveAsset = async (e) => {
    e.preventDefault();
    if (!assetForm.name.trim()) return;
    try {
      setSavingAsset(true);
      const payload = {
        ...assetForm,
        value: Number(assetForm.value) || 0,
        deliveredAt: assetForm.deliveredAt || null,
        renewalDate: assetForm.renewalDate || null,
      };
      if (assetModal.editing?._id) {
        await salesService.updateClientAsset(id, assetModal.editing._id, payload);
        toast.success('Asset updated!');
      } else {
        await salesService.addClientAsset(id, payload);
        toast.success('Asset added to client portfolio!');
      }
      setAssetModal({ open: false, editing: null });
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save asset');
    } finally {
      setSavingAsset(false);
    }
  };

  const handleDeleteAsset = async (assetId) => {
    if (!window.confirm('Delete this client asset?')) return;
    try {
      await salesService.deleteClientAsset(id, assetId);
      toast.success('Asset removed.');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete asset');
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile) {
      toast.error('Please pick a file to upload.');
      return;
    }
    try {
      setUploadingDoc(true);
      const fd = new FormData();
      fd.append('document', docFile);
      fd.append('category', docCategory);
      fd.append('name', docFile.name);
      await salesService.uploadClientDocument(id, fd);
      setDocFile(null);
      const inputEl = document.getElementById('c360-doc-file-input');
      if (inputEl) inputEl.value = '';
      toast.success('Document uploaded securely!');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload document');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDoc = async (docId) => {
    if (!window.confirm('Delete this document permanently?')) return;
    try {
      await salesService.deleteClientDocument(id, docId);
      toast.success('Document deleted.');
      fetchClient();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete document');
    }
  };

  const resolveDocUrl = (url) => {
    if (!url) return '#';
    return /^https?:\/\//i.test(url) ? url : `${SERVER_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const getInitials = (name) => (name ? name.substring(0, 2).toUpperCase() : '??');

  if (loading) return <div className="loading-container"><Loader /></div>;
  if (!client) return <div className="error-state">Client not found</div>;

  const { deals, open, won, latest } = accountSummary(client);
  const events = customerEvents(client.notes, deals, term, kind);
  const amounts = (records) => totals(records).map(([currency, amount]) => formatCurrency(amount, currency)).join(' / ') || 'None';

  const fin = client.financials || {};
  const invoices = Array.isArray(client.invoices) ? client.invoices : [];
  const payments = Array.isArray(client.payments) ? client.payments : [];
  const assets = Array.isArray(client.assets) ? client.assets : [];
  const documents = Array.isArray(client.documents) ? client.documents : [];
  const quotations = Array.isArray(client.quotations) ? client.quotations : [];
  const proposals = Array.isArray(client.proposals) ? client.proposals : [];
  const addressParts = [client.address?.street, client.address?.city, client.address?.state, client.address?.zipCode, client.address?.country].filter(Boolean);

  return (
    <div className="lead-details-page">
      {/* HEADER */}
      <header className="details-header-compact">
        <div className="header-top-row" style={{ flexWrap: 'wrap', gap: '12px' }}>
          <div className="header-left-section">
            <button className="back-nav-button" onClick={() => navigate('/sales/clients')} title="Back to Clients">
              <FiArrowLeft />
            </button>
            <div className="header-avatar-md">{getInitials(client.name)}</div>
            <div className="header-info">
              <div className="title-row">
                <h1 className="lead-name">{client.name}</h1>
                <span
                  style={{
                    padding: '3px 10px',
                    borderRadius: '999px',
                    fontSize: '11.5px',
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    background: client.status === 'active' ? '#dcfce7' : client.status === 'prospect' ? '#fef3c7' : '#fee2e2',
                    color: client.status === 'active' ? '#15803d' : client.status === 'prospect' ? '#b45309' : '#b91c1c',
                  }}
                >
                  {client.status || 'active'}
                </span>
              </div>
              <div className="meta-row">
                <span className="meta-detail-text">{client.company || 'No Company'}</span>
                {client.gstin && (
                  <>
                    <span className="meta-separator">•</span>
                    <span className="meta-detail-text" style={{ fontFamily: 'monospace' }}>GST: {client.gstin}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="header-actions-row" style={{ borderTop: 'none', marginTop: 0, paddingTop: 0, flexWrap: 'wrap', gap: '8px' }}>
            <button className="btn btn-outline btn-sm" onClick={handleSharePortal} disabled={portalBusy} style={{ borderColor: '#4f46e5', color: '#4f46e5' }}>
              <FiShare2 size={14} /> {portalBusy ? 'Generating...' : 'Share Portal'}
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => { setActiveTab('payments'); setShowPaymentModal(true); }}>
              <FiDollarSign size={14} /> Record Payment
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/sales/quotations/new?clientId=${id}`, { state: { client } })}>
              <FiFileText size={14} /> New Quote
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => setShowFollowUpModal(true)}>
              <FiCalendar size={14} /> Follow-up
            </button>
            <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/sales/clients/${id}/edit`)}>
              <FiEdit size={14} /> Edit
            </button>
          </div>
        </div>
      </header>

      {/* Financial Snapshot KPIs */}
      <div className="c360-kpi-grid">
        <div className="c360-kpi">
          <span>Total Billed</span>
          <strong>{formatCurrency(fin.totalInvoiced ?? 0)}</strong>
          <small style={{ color: '#64748b' }}>{fin.invoiceCount ?? invoices.length} invoice(s)</small>
        </div>
        <div className="c360-kpi paid">
          <span>Total Paid</span>
          <strong>{formatCurrency(fin.totalPaid ?? client.totalRevenue ?? 0)}</strong>
          <small style={{ color: '#64748b' }}>{payments.length} payment(s) received</small>
        </div>
        <div className="c360-kpi pending">
          <span>Pending / Due</span>
          <strong>{formatCurrency(fin.totalPending ?? 0)}</strong>
          <small style={{ color: '#64748b' }}>{fin.pendingInvoiceCount ?? 0} pending invoice(s)</small>
        </div>
        <div className="c360-kpi overdue">
          <span>Overdue</span>
          <strong>{formatCurrency(fin.totalOverdue ?? 0)}</strong>
          <small style={{ color: '#64748b' }}>Assets: {assets.length} • Docs: {documents.length}</small>
        </div>
      </div>

      {/* Tabbed Navigation */}
      <nav className="c360-tabs" role="tablist" aria-label="Client 360 sections">
        {[
          { id: 'overview', label: 'Overview', icon: FiLayers },
          { id: 'payments', label: 'Payments & Invoices', icon: FiCreditCard, count: invoices.length + payments.length },
          { id: 'assets', label: 'Assets & Deliverables', icon: FiBox, count: assets.length },
          { id: 'documents', label: 'Documents', icon: FiFileText, count: documents.length },
          { id: 'quotes', label: 'Quotations & Proposals', icon: FiCheckCircle, count: quotations.length + proposals.length },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`c360-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {tab.count !== undefined && <span className="c360-tab-badge">{tab.count}</span>}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <>
          <section aria-label="Customer overview" className="lb-overview">
            <div>Open deals ({open.length})<strong>{amounts(open)}</strong></div>
            <div>Won deals ({won.length})<strong>{amounts(won)}</strong></div>
            <div>Contacts<strong>{client.contacts?.length || 0}</strong></div>
            <div>Latest note<strong>{latest ? formatDate(latest) : 'No notes'}</strong></div>
          </section>

          <main className="details-grid">
            <div className="left-column">
              <section className="sp-block customer-events">
                <h2>Customer timeline</h2>
                <div className="sp-controls">
                  <input type="search" placeholder="Search notes and deals" value={term} onChange={(e) => { setTerm(e.target.value); setLimit(10); }} />
                  <select value={kind} onChange={(e) => { setKind(e.target.value); setLimit(10); }}>
                    <option value="All">All events</option>
                    <option value="Note">Notes</option>
                    <option value="Deal">Deals</option>
                  </select>
                </div>
                <small aria-live="polite">{events.length} matching events</small>
                {events.slice(0, limit).map((item, i) => (
                  <article key={i}>
                    <small>{item.type} / {item.date ? formatDate(item.date) : 'Date unavailable'}</small>
                    {item.id ? <button type="button" onClick={() => navigate('/sales/deals/' + item.id)}>{item.text}</button> : <p>{item.text}</p>}
                  </article>
                ))}
                {events.length > limit && <button className="btn btn-outline" onClick={() => setLimit((n) => n + 10)}>Show more</button>}
                <Draft row={{ name: client.name, email: client.email, phone: client.phone, status: open.length ? 'qualified' : 'contacted' }} enabled={false} />
              </section>

              <div className="card details-card">
                <div className="card-header-sm card-header-with-tabs">
                  <h3>Contact Persons</h3>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowContactModal(true)}>
                    <FiPlus size={14} /> Add Contact
                  </button>
                </div>
                <div className="card-body">
                  {client.contacts && client.contacts.length > 0 ? (
                    <div className="info-list-compact">
                      {client.contacts.map((contact, idx) => (
                        <div key={idx} className="info-item-compact" style={{ flexWrap: 'wrap', gap: '8px' }}>
                          <div className="info-item-left">
                            <div className="mini-avatar">{getInitials(contact.name)}</div>
                            <div>
                              <span className="contact-value" style={{ fontWeight: 600 }}>{contact.name}</span>
                              {contact.designation && <div style={{ fontSize: '11px', color: '#64748b' }}>{contact.designation}</div>}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '12px', fontSize: '13px', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                            {contact.email && <span><FiMail size={12} /> {contact.email}</span>}
                            {contact.phone && <span><FiPhone size={12} /> {contact.phone}</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>No contact persons added yet.</p>
                  )}
                </div>
              </div>

              <div className="card details-card">
                <div className="card-header-sm"><h3>Notes</h3></div>
                <div className="card-body">
                  <textarea
                    className="form-textarea"
                    rows="3"
                    placeholder="Add a note about this client..."
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    style={{ width: '100%', resize: 'vertical', minHeight: '80px' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '10px' }}>
                    <button className="btn btn-primary btn-sm" onClick={handleAddNote} disabled={addingNote || !noteContent.trim()}>
                      {addingNote ? 'Adding...' : 'Add Note'}
                    </button>
                  </div>
                  <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    {client.notes && client.notes.length > 0 ? (
                      client.notes.map((note, idx) => (
                        <div key={idx} style={{ background: 'var(--surface)', padding: '12px', borderRadius: '8px', border: '1px solid var(--border)' }}>
                          <div style={{ fontSize: '13px', whiteSpace: 'pre-wrap' }}>{note.content}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '6px' }}>
                            {formatDate(note.addedAt || note.createdAt)} by {note.addedBy?.name || 'User'}
                          </div>
                        </div>
                      ))
                    ) : (
                      <p style={{ color: 'var(--text-muted)' }}>No notes yet.</p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="right-column">
              <div className="card details-card">
                <div className="card-header-sm"><h3>Contact &amp; Tax Info</h3></div>
                <div className="card-body">
                  <div className="info-list-compact">
                    <div className="info-item-compact"><span><FiMail size={13} /> Email</span><strong>{client.email || 'N/A'}</strong></div>
                    <div className="info-item-compact"><span><FiPhone size={13} /> Phone</span><strong>{client.phone || 'N/A'}</strong></div>
                    <div className="info-item-compact"><span><FiBriefcase size={13} /> Company</span><strong>{client.company || 'N/A'}</strong></div>
                    <div className="info-item-compact"><span><FiGlobe size={13} /> Industry</span><strong>{client.industry || 'N/A'}</strong></div>
                    <div className="info-item-compact"><span>GSTIN</span><strong style={{ fontFamily: 'monospace' }}>{client.gstin || '—'}</strong></div>
                    <div className="info-item-compact"><span>PAN</span><strong style={{ fontFamily: 'monospace' }}>{client.pan || '—'}</strong></div>
                    <div className="info-item-compact"><span><FiMapPin size={13} /> Address</span><strong style={{ textAlign: 'right', maxWidth: '60%' }}>{addressParts.join(', ') || '—'}</strong></div>
                  </div>
                </div>
              </div>

              <div className="card details-card">
                <div className="card-header-sm"><h3>Linked Deals ({deals.length})</h3></div>
                <div className="card-body">
                  {deals.length > 0 ? (
                    <div className="info-list-compact">
                      {deals.map((deal) => (
                        <div key={deal._id} className="info-item-compact clickable" onClick={() => navigate(`/sales/deals/${deal._id}`)}>
                          <span style={{ fontWeight: 600 }}>{deal.title || deal.name}</span>
                          <span style={{ fontWeight: 700 }}>{formatCurrency(deal.value, deal.currency)}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>No linked deals.</p>
                  )}
                </div>
              </div>
            </div>
          </main>
        </>
      )}

      {/* TAB 2: PAYMENTS & INVOICES */}
      {activeTab === 'payments' && (
        <>
          <div className="c360-panel">
            <div className="c360-panel-head">
              <h3>Invoices ({invoices.length})</h3>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button className="btn btn-outline btn-sm" onClick={() => navigate('/finance/invoices/new', { state: { client } })}>
                  <FiPlus size={14} /> Create Invoice
                </button>
                <button className="btn btn-primary btn-sm" onClick={() => setShowPaymentModal(true)}>
                  <FiDollarSign size={14} /> Record Payment
                </button>
              </div>
            </div>
            <div className="table-container-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Invoice #</th>
                    <th>Status</th>
                    <th>Issue Date</th>
                    <th>Due Date</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Balance Due</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.length > 0 ? invoices.map((inv) => {
                    const due = Math.max(0, (Number(inv.total) || 0) - (Number(inv.amountPaid) || 0));
                    return (
                      <tr key={inv._id}>
                        <td style={{ fontWeight: 700 }}>{inv.invoiceNumber || inv._id.slice(-6)}</td>
                        <td style={{ textTransform: 'capitalize' }}>{inv.status}</td>
                        <td>{inv.issueDate ? formatDate(inv.issueDate) : '-'}</td>
                        <td>{inv.dueDate ? formatDate(inv.dueDate) : '-'}</td>
                        <td style={{ fontWeight: 600 }}>{formatCurrency(inv.total || 0, inv.currency)}</td>
                        <td style={{ color: '#059669', fontWeight: 700 }}>{formatCurrency(inv.amountPaid || 0, inv.currency)}</td>
                        <td style={{ color: due > 0 ? '#dc2626' : '#64748b', fontWeight: 700 }}>{formatCurrency(due, inv.currency)}</td>
                        <td>
                          {due > 0 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              onClick={() => {
                                setPaymentForm((prev) => ({ ...prev, invoiceId: inv._id, amount: String(due) }));
                                setShowPaymentModal(true);
                              }}
                            >
                              Collect
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr><td colSpan="8" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No invoices yet for this client. You can still record direct advance payments above.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="c360-panel">
            <div className="c360-panel-head">
              <h3>Payment History ({payments.length})</h3>
            </div>
            <div className="table-container-responsive">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Amount</th>
                    <th>Method</th>
                    <th>Reference</th>
                    <th>Status</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.length > 0 ? payments.map((p) => (
                    <tr key={p._id}>
                      <td>{formatDate(p.paidAt || p.paymentDate || p.createdAt)}</td>
                      <td style={{ fontWeight: 700, color: '#059669' }}>{formatCurrency(p.amount || 0)}</td>
                      <td style={{ textTransform: 'capitalize' }}>{String(p.method || p.paymentMethod || 'bank_transfer').replace(/_/g, ' ')}</td>
                      <td style={{ fontFamily: 'monospace' }}>{p.reference || p.transactionId || '—'}</td>
                      <td style={{ textTransform: 'capitalize' }}>{p.status || 'completed'}</td>
                      <td>{p.notes || '—'}</td>
                    </tr>
                  )) : (
                    <tr><td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)' }}>No payments recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* TAB 3: ASSETS & DELIVERABLES */}
      {activeTab === 'assets' && (
        <div className="c360-panel">
          <div className="c360-panel-head">
            <h3>Client Assets &amp; Deliverables ({assets.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={openAddAsset}>
              <FiPlus size={14} /> Add Asset
            </button>
          </div>
          {assets.length > 0 ? (
            <div className="c360-asset-grid">
              {assets.map((asset) => (
                <article key={asset._id} className="c360-asset-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <strong style={{ fontSize: '15px' }}>{asset.name}</strong>
                      <div style={{ fontSize: '11.5px', textTransform: 'uppercase', color: '#4f46e5', fontWeight: 700 }}>
                        {asset.category}
                      </div>
                    </div>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: 700,
                        textTransform: 'capitalize',
                        background: ['active', 'delivered'].includes(asset.status) ? '#dcfce7' : ['expiring', 'pending'].includes(asset.status) ? '#fef3c7' : '#fee2e2',
                        color: ['active', 'delivered'].includes(asset.status) ? '#15803d' : ['expiring', 'pending'].includes(asset.status) ? '#b45309' : '#b91c1c',
                      }}
                    >
                      {asset.status}
                    </span>
                  </div>
                  {asset.identifier && <div style={{ fontSize: '12.5px', fontFamily: 'monospace', color: '#475569' }}>{asset.identifier}</div>}
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#059669' }}>{formatCurrency(asset.value || 0)}</div>
                  <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    {asset.deliveredAt && <span>Delivered: {formatDate(asset.deliveredAt)}</span>}
                    {asset.renewalDate && <span>Renewal: {formatDate(asset.renewalDate)}</span>}
                  </div>
                  {asset.notes && <p style={{ fontSize: '12.5px', margin: 0, color: 'var(--text-muted)' }}>{asset.notes}</p>}
                  <div style={{ display: 'flex', gap: '8px', marginTop: '6px' }}>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => openEditAsset(asset)}>
                      <FiEdit size={12} /> Edit
                    </button>
                    <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }} onClick={() => handleDeleteAsset(asset._id)}>
                      <FiTrash2 size={12} /> Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '28px' }}>
              No assets tracked yet. Add domains, hosting, websites, apps, licenses, or delivered files.
            </p>
          )}
        </div>
      )}

      {/* TAB 4: DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="c360-panel">
          <div className="c360-panel-head">
            <h3>Client Documents ({documents.length})</h3>
          </div>

          <form className="c360-upload-box" onSubmit={handleUploadDoc}>
            <div className="c360-field">
              <label htmlFor="c360-doc-file-input">Upload File (PDF, DOC, XLS, JPG, PNG • Max 10MB)</label>
              <input
                id="c360-doc-file-input"
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png"
                onChange={(e) => setDocFile(e.target.files?.[0] || null)}
              />
            </div>
            <div className="c360-field">
              <label>Category</label>
              <select value={docCategory} onChange={(e) => setDocCategory(e.target.value)}>
                {DOC_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat.toUpperCase()}</option>
                ))}
              </select>
            </div>
            <button type="submit" className="btn btn-primary" disabled={uploadingDoc || !docFile} style={{ height: '40px' }}>
              <FiUpload size={14} /> {uploadingDoc ? 'Uploading...' : 'Upload Document'}
            </button>
          </form>

          {documents.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {documents.map((doc) => (
                <div key={doc._id} className="c360-doc-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <FiFileText size={20} color="#2563eb" />
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ display: 'block', fontSize: '14px' }}>{doc.name || 'Document'}</strong>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>
                        {(doc.category || 'general').toUpperCase()} • {doc.uploadedAt ? formatDate(doc.uploadedAt) : ''}
                        {doc.size ? ` • ${(doc.size / 1024).toFixed(1)} KB` : ''}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <a
                      href={resolveDocUrl(doc.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-secondary"
                      style={{ textDecoration: 'none' }}
                    >
                      <FiDownload size={13} /> Open / Download
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm"
                      style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}
                      onClick={() => handleDeleteDoc(doc._id)}
                    >
                      <FiTrash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '24px' }}>
              No documents uploaded yet. Upload agreements, KYC, GST certificates, or signed proposals above.
            </p>
          )}
        </div>
      )}

      {/* TAB 5: QUOTATIONS & PROPOSALS */}
      {activeTab === 'quotes' && (
        <div className="c360-panel">
          <div className="c360-panel-head">
            <h3>Quotations ({quotations.length}) &amp; Proposals ({proposals.length})</h3>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/sales/quotations/new?clientId=${id}`, { state: { client } })}>
              <FiPlus size={14} /> Create Quotation
            </button>
          </div>
          {quotations.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
              {quotations.map((q) => (
                <div key={q._id} className="c360-doc-row" style={{ cursor: 'pointer' }} onClick={() => navigate(`/sales/quotations/${q._id}`)}>
                  <div>
                    <strong>{q.quotationNumber} — {q.quotationName}</strong>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>
                      Status: <span style={{ textTransform: 'capitalize', fontWeight: 700 }}>{q.status}</span> • {formatDate(q.quotationDate || q.createdAt)}
                    </div>
                  </div>
                  <strong style={{ fontSize: '15px' }}>{formatCurrency(q.total || 0, q.currency || 'INR')}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No quotations linked to this client yet.</p>
          )}
          {proposals.length > 0 && (
            <>
              <h4 style={{ margin: '16px 0 10px' }}>Proposals</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {proposals.map((p) => (
                  <div key={p._id} className="c360-doc-row" style={{ cursor: 'pointer' }} onClick={() => navigate(`/sales/proposals/${p._id}`)}>
                    <strong>{p.title || p.proposalNumber}</strong>
                    <span>{formatCurrency(p.total || 0, p.currency || 'INR')}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* MODALS */}
      <Modal isOpen={showContactModal} onClose={() => setShowContactModal(false)} title="Add Contact Person">
        <form onSubmit={handleSaveContact} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="c360-field">
            <label>Name *</label>
            <input type="text" required value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} />
          </div>
          <div className="c360-field">
            <label>Designation</label>
            <input type="text" value={contactForm.designation} onChange={(e) => setContactForm({ ...contactForm, designation: e.target.value })} />
          </div>
          <div className="c360-field">
            <label>Email</label>
            <input type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} />
          </div>
          <div className="c360-field">
            <label>Phone</label>
            <input type="tel" value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowContactModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingContact}>{savingContact ? 'Saving...' : 'Save Contact'}</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={showPaymentModal} onClose={() => setShowPaymentModal(false)} title="Record Client Payment">
        <form onSubmit={handleRecordPayment} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="c360-field">
            <label>Link to Invoice (Optional)</label>
            <select
              value={paymentForm.invoiceId}
              onChange={(e) => {
                const picked = invoices.find((inv) => inv._id === e.target.value);
                const due = picked ? Math.max(0, (Number(picked.total) || 0) - (Number(picked.amountPaid) || 0)) : '';
                setPaymentForm({ ...paymentForm, invoiceId: e.target.value, ...(due ? { amount: String(due) } : {}) });
              }}
            >
              <option value="">Direct / Advance Payment (No specific invoice)</option>
              {invoices
                .filter((inv) => (Number(inv.total) || 0) > (Number(inv.amountPaid) || 0))
                .map((inv) => {
                  const due = Math.max(0, (Number(inv.total) || 0) - (Number(inv.amountPaid) || 0));
                  return (
                    <option key={inv._id} value={inv._id}>
                      {inv.invoiceNumber || inv._id.slice(-6)} — Due: {formatCurrency(due, inv.currency)}
                    </option>
                  );
                })}
            </select>
          </div>
          <div className="c360-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="c360-field">
              <label>Amount Received *</label>
              <input type="number" min="1" step="0.01" required value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
            </div>
            <div className="c360-field">
              <label>Payment Date</label>
              <input type="date" value={paymentForm.paidAt} onChange={(e) => setPaymentForm({ ...paymentForm, paidAt: e.target.value })} />
            </div>
          </div>
          <div className="c360-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="c360-field">
              <label>Method</label>
              <select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}>
                <option value="bank_transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="razorpay">Razorpay</option>
              </select>
            </div>
            <div className="c360-field">
              <label>Reference / UTR</label>
              <input type="text" placeholder="Txn ID / UTR" value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} />
            </div>
          </div>
          <div className="c360-field">
            <label>Notes</label>
            <textarea rows={2} value={paymentForm.notes} onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowPaymentModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingPayment}>{savingPayment ? 'Recording...' : 'Save Payment'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={assetModal.open}
        onClose={() => setAssetModal({ open: false, editing: null })}
        title={assetModal.editing ? 'Edit Client Asset' : 'Add Client Asset / Deliverable'}
      >
        <form onSubmit={handleSaveAsset} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="c360-field">
            <label>Asset Name *</label>
            <input type="text" required placeholder="e.g. Company Website, Domain radhix.in" value={assetForm.name} onChange={(e) => setAssetForm({ ...assetForm, name: e.target.value })} />
          </div>
          <div className="c360-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="c360-field">
              <label>Category</label>
              <select value={assetForm.category} onChange={(e) => setAssetForm({ ...assetForm, category: e.target.value })}>
                {ASSET_CATEGORIES.map((c) => <option key={c} value={c}>{c.toUpperCase()}</option>)}
              </select>
            </div>
            <div className="c360-field">
              <label>Status</label>
              <select value={assetForm.status} onChange={(e) => setAssetForm({ ...assetForm, status: e.target.value })}>
                {ASSET_STATUSES.map((s) => <option key={s} value={s}>{s.toUpperCase()}</option>)}
              </select>
            </div>
          </div>
          <div className="c360-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="c360-field">
              <label>URL / ID / Serial Key</label>
              <input type="text" placeholder="domain / server / license key" value={assetForm.identifier} onChange={(e) => setAssetForm({ ...assetForm, identifier: e.target.value })} />
            </div>
            <div className="c360-field">
              <label>Asset Value (₹)</label>
              <input type="number" min="0" value={assetForm.value} onChange={(e) => setAssetForm({ ...assetForm, value: e.target.value })} />
            </div>
          </div>
          <div className="c360-form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="c360-field">
              <label>Delivered Date</label>
              <input type="date" value={assetForm.deliveredAt} onChange={(e) => setAssetForm({ ...assetForm, deliveredAt: e.target.value })} />
            </div>
            <div className="c360-field">
              <label>Renewal / Expiry Date</label>
              <input type="date" value={assetForm.renewalDate} onChange={(e) => setAssetForm({ ...assetForm, renewalDate: e.target.value })} />
            </div>
          </div>
          <div className="c360-field">
            <label>Notes / Handover Info</label>
            <textarea rows={2} value={assetForm.notes} onChange={(e) => setAssetForm({ ...assetForm, notes: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setAssetModal({ open: false, editing: null })}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={savingAsset}>{savingAsset ? 'Saving...' : assetModal.editing ? 'Update Asset' : 'Add Asset'}</button>
          </div>
        </form>
      </Modal>

      <ScheduleFollowUpModal
        isOpen={showFollowUpModal}
        onClose={() => setShowFollowUpModal(false)}
        prefilledData={{ type: 'client', relatedId: id, entity: client }}
        onSuccess={async () => {
          setShowFollowUpModal(false);
          toast.success('Follow-up scheduled for client!');
          await fetchClient();
        }}
      />
    </div>
  );
}

export default ClientDetails;
