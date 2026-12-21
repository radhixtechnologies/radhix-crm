import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  FiCreditCard,
  FiBox,
  FiFileText,
  FiLifeBuoy,
  FiDownload,
  FiExternalLink,
  FiCheckCircle,
  FiShield,
  FiSend,
  FiStar,
} from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import { SERVER_ORIGIN } from '../../services/api';
import UpiPaymentQR from '../../components/common/UpiPaymentQR';
import { formatCurrency, formatDate } from '../../utils/format';
import './PublicClientPortal.css';

const PublicClientPortal = () => {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [portal, setPortal] = useState(null);
  const [tab, setTab] = useState('invoices');
  const [notice, setNotice] = useState('');

  // Support ticket form
  const [ticketForm, setTicketForm] = useState({ subject: '', description: '', priority: 'medium', category: 'general' });
  const [submittingTicket, setSubmittingTicket] = useState(false);

  // CSAT
  const [csatDraft, setCsatDraft] = useState({});

  const loadPortal = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getPublicClientPortal(token);
      if (res.data?.success) setPortal(res.data.data);
      else setError('Portal not available.');
    } catch (err) {
      setError(err?.response?.data?.message || 'This portal link is invalid or expired.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadPortal();
  }, [loadPortal]);

  const handleSubmitTicket = async (e) => {
    e.preventDefault();
    if (!ticketForm.subject.trim() || !ticketForm.description.trim()) return;
    try {
      setSubmittingTicket(true);
      const res = await enterpriseService.createPortalTicket(token, ticketForm);
      setNotice(res.data?.message || 'Support ticket submitted!');
      setTicketForm({ subject: '', description: '', priority: 'medium', category: 'general' });
      await loadPortal();
      setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      setNotice(err?.response?.data?.message || 'Failed to submit ticket.');
    } finally {
      setSubmittingTicket(false);
    }
  };

  const handleSubmitCsat = async (ticketId) => {
    const draft = csatDraft[ticketId] || {};
    if (!draft.rating) return;
    try {
      await enterpriseService.submitPortalCsat(token, {
        ticketId,
        rating: draft.rating,
        feedback: draft.feedback || '',
      });
      setNotice('Thank you for rating our support!');
      await loadPortal();
      setTimeout(() => setNotice(''), 4000);
    } catch (err) {
      setNotice(err?.response?.data?.message || 'Could not submit rating.');
    }
  };

  const resolveDocUrl = (url) => {
    if (!url) return '#';
    return /^https?:\/\//i.test(url) ? url : `${SERVER_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  if (loading) {
    return (
      <div className="pcp-shell">
        <div className="pcp-container">
          <div className="pcp-card" style={{ textAlign: 'center', padding: '56px' }}>Loading your Client Portal...</div>
        </div>
      </div>
    );
  }

  if (error || !portal) {
    return (
      <div className="pcp-shell">
        <div className="pcp-container">
          <div className="pcp-card" style={{ textAlign: 'center', padding: '56px', color: '#b91c1c' }}>
            <h2>Client Portal Unavailable</h2>
            <p>{error}</p>
          </div>
        </div>
      </div>
    );
  }

  const { client, company, financials, invoices = [], payments = [], assets = [], documents = [], quotations = [], contracts = [], tickets = [] } = portal;
  const brandName = company?.branding?.companyDisplayName || company?.name || 'Client Portal';

  return (
    <div className="pcp-shell">
      <div className="pcp-container">
        <header className="pcp-hero">
          <div>
            <div style={{ fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.09em', color: '#93c5fd', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <FiShield /> Self-Service Client Portal
            </div>
            <h1>Welcome, {client.company || client.name}</h1>
            <div style={{ fontSize: '13.5px', color: '#cbd5e1' }}>
              Powered by {brandName}{company?.phone ? ` • ${company.phone}` : ''}{company?.email ? ` • ${company.email}` : ''}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '12px', color: '#cbd5e1' }}>Balance Due</div>
            <div style={{ fontSize: '28px', fontWeight: 800 }}>
              {formatCurrency(financials.totalPending || 0)}
            </div>
          </div>
        </header>

        {notice && (
          <div className="pcp-card" style={{ background: '#ecfdf5', borderColor: '#86efac', color: '#047857', fontWeight: 700, padding: '14px 18px' }}>
            <FiCheckCircle style={{ verticalAlign: 'middle', marginRight: '8px' }} /> {notice}
          </div>
        )}

        <section className="pcp-kpis">
          <div className="pcp-kpi"><span>Total Billed</span><strong>{formatCurrency(financials.totalInvoiced || 0)}</strong></div>
          <div className="pcp-kpi"><span>Total Paid</span><strong style={{ color: '#059669' }}>{formatCurrency(financials.totalPaid || 0)}</strong></div>
          <div className="pcp-kpi"><span>Pending Due</span><strong style={{ color: '#d97706' }}>{formatCurrency(financials.totalPending || 0)}</strong></div>
          <div className="pcp-kpi"><span>Overdue</span><strong style={{ color: '#dc2626' }}>{formatCurrency(financials.totalOverdue || 0)}</strong></div>
        </section>

        <nav className="pcp-tabs" role="tablist">
          {[
            { id: 'invoices', label: `Invoices & Pay (${invoices.length})`, icon: FiCreditCard },
            { id: 'assets', label: `Assets & Renewals (${assets.length})`, icon: FiBox },
            { id: 'docs', label: `Docs & Agreements (${documents.length + quotations.length + contracts.length})`, icon: FiFileText },
            { id: 'support', label: `Support Tickets (${tickets.length})`, icon: FiLifeBuoy },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`pcp-tab ${tab === item.id ? 'is-active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={15} /> {item.label}
              </button>
            );
          })}
        </nav>

        {tab === 'invoices' && (
          <div className="pcp-grid-2">
            <section className="pcp-card" style={{ gridColumn: financials.totalPending > 0 && (company?.upiId || company?.bankDetails?.accountNumber) ? undefined : '1 / -1' }}>
              <h2>Invoices ({invoices.length})</h2>
              <div style={{ overflowX: 'auto' }}>
                <table className="pcp-table">
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th>Date</th>
                      <th>Total</th>
                      <th>Due</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoices.length ? invoices.map((inv) => {
                      const due = inv.balanceDue ?? Math.max(0, (inv.total || 0) - (inv.amountPaid || 0));
                      return (
                        <tr key={inv._id}>
                          <td><strong>{inv.invoiceNumber}</strong></td>
                          <td>{inv.issueDate ? formatDate(inv.issueDate) : '-'}</td>
                          <td>{formatCurrency(inv.total || 0, inv.currency)}</td>
                          <td style={{ fontWeight: 700, color: due > 0 ? '#dc2626' : '#059669' }}>{formatCurrency(due, inv.currency)}</td>
                          <td><span className={`pcp-badge ${inv.status === 'paid' ? 'ok' : due > 0 ? 'warn' : ''}`}>{inv.status}</span></td>
                        </tr>
                      );
                    }) : (
                      <tr><td colSpan="5" style={{ textAlign: 'center', color: '#64748b', padding: '20px' }}>No invoices published yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              {payments.length > 0 && (
                <>
                  <h2 style={{ marginTop: '22px' }}>Recent Payments</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {payments.slice(0, 10).map((p) => (
                      <div key={p._id} className="pcp-item">
                        <div>
                          <strong style={{ color: '#059669' }}>{formatCurrency(p.amount || 0)}</strong>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {formatDate(p.paidAt)} • {String(p.method || '').replace(/_/g, ' ')} {p.reference ? `• Ref: ${p.reference}` : ''}
                          </div>
                        </div>
                        <span className="pcp-badge ok">Received</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>

            {financials.totalPending > 0 && (company?.upiId || company?.bankDetails?.accountNumber) && (
              <section className="pcp-card">
                <h2>Pay Balance Online</h2>
                {company?.upiId && (
                  <UpiPaymentQR
                    upiId={company.upiId}
                    payeeName={company.upiName || brandName}
                    amount={financials.totalPending}
                    invoiceNumber={`DUE-${client.company || client.name}`}
                  />
                )}
                {company?.bankDetails?.accountNumber && (
                  <div style={{ marginTop: '16px', padding: '14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '13px', lineHeight: 1.7 }}>
                    <strong>Bank Transfer (NEFT / IMPS / RTGS)</strong>
                    <div>Account Name: {brandName}</div>
                    <div>Bank: {company.bankDetails.bankName}</div>
                    <div>A/C No: {company.bankDetails.accountNumber}</div>
                    <div>IFSC: {company.bankDetails.ifscCode}</div>
                  </div>
                )}
              </section>
            )}
          </div>
        )}

        {tab === 'assets' && (
          <section className="pcp-card">
            <h2>Your Assets &amp; Renewals</h2>
            {assets.length ? (
              <div className="pcp-grid-2">
                {assets.map((asset) => (
                  <div key={asset._id} className="pcp-item" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '8px' }}>
                      <div>
                        <strong>{asset.name}</strong>
                        <div style={{ fontSize: '11.5px', color: '#4f46e5', fontWeight: 700, textTransform: 'uppercase' }}>{asset.category}</div>
                      </div>
                      <span className={`pcp-badge ${asset.status === 'active' || asset.status === 'delivered' ? 'ok' : asset.status === 'expired' ? 'bad' : 'warn'}`}>{asset.status}</span>
                    </div>
                    {asset.identifier && <div style={{ fontFamily: 'monospace', fontSize: '12.5px', color: '#475569' }}>{asset.identifier}</div>}
                    <div style={{ fontSize: '12.5px', color: '#475569' }}>
                      {asset.renewalDate ? `Renewal Date: ${formatDate(asset.renewalDate)}` : 'No upcoming renewal date'}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ color: '#64748b' }}>No assets assigned yet.</p>
            )}
          </section>
        )}

        {tab === 'docs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <section className="pcp-card">
              <h2>Documents ({documents.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {documents.length ? documents.map((d) => (
                  <div key={d._id} className="pcp-item">
                    <div>
                      <strong>{d.name}</strong>
                      <div style={{ fontSize: '12px', color: '#64748b' }}>{(d.category || 'general').toUpperCase()} • {formatDate(d.uploadedAt)}</div>
                    </div>
                    <a href={resolveDocUrl(d.url)} target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-secondary" style={{ textDecoration: 'none' }}>
                      <FiDownload /> Download
                    </a>
                  </div>
                )) : <p style={{ color: '#64748b' }}>No shared documents yet.</p>}
              </div>
            </section>

            <div className="pcp-grid-2">
              <section className="pcp-card">
                <h2>Quotations ({quotations.length})</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {quotations.length ? quotations.map((q) => (
                    <div key={q._id} className="pcp-item">
                      <div>
                        <strong>{q.quotationNumber} — {q.quotationName}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{formatCurrency(q.grandTotal ?? q.total ?? 0, q.currency)} • {q.status}</div>
                      </div>
                      {q.publicToken && (
                        <a href={`/quote/${q.publicToken}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary" style={{ textDecoration: 'none' }}>
                          <FiExternalLink /> Open
                        </a>
                      )}
                    </div>
                  )) : <p style={{ color: '#64748b' }}>No quotations shared yet.</p>}
                </div>
              </section>

              <section className="pcp-card">
                <h2>Agreements &amp; Contracts ({contracts.length})</h2>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {contracts.length ? contracts.map((c) => (
                    <div key={c._id} className="pcp-item">
                      <div>
                        <strong>{c.contractNumber} — {c.title}</strong>
                        <div style={{ fontSize: '12px', color: '#64748b' }}>{c.status}{c.clientSignature?.signedByName ? ` • Signed by ${c.clientSignature.signedByName}` : ''}</div>
                      </div>
                      {c.publicToken && (
                        <a href={`/contract/${c.publicToken}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-primary" style={{ textDecoration: 'none' }}>
                          <FiExternalLink /> {c.status === 'signed' ? 'View' : 'Sign'}
                        </a>
                      )}
                    </div>
                  )) : <p style={{ color: '#64748b' }}>No contracts shared yet.</p>}
                </div>
              </section>
            </div>
          </div>
        )}

        {tab === 'support' && (
          <div className="pcp-grid-2">
            <section className="pcp-card">
              <h2>Raise a Support Request</h2>
              <form onSubmit={handleSubmitTicket} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <input className="pcp-input" required placeholder="Subject / Issue title" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} />
                <div className="pcp-grid-2">
                  <select className="pcp-select" value={ticketForm.priority} onChange={(e) => setTicketForm({ ...ticketForm, priority: e.target.value })}>
                    <option value="low">Low Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="high">High Priority</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <select className="pcp-select" value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })}>
                    <option value="general">General</option>
                    <option value="billing">Billing / Invoice</option>
                    <option value="technical">Technical Support</option>
                    <option value="renewal">Renewal / AMC</option>
                  </select>
                </div>
                <textarea className="pcp-textarea" rows={4} required placeholder="Describe your issue or request..." value={ticketForm.description} onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })} />
                <button type="submit" className="btn btn-primary" disabled={submittingTicket}>
                  <FiSend /> {submittingTicket ? 'Submitting...' : 'Submit Ticket'}
                </button>
              </form>
            </section>

            <section className="pcp-card">
              <h2>Your Tickets ({tickets.length})</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {tickets.length ? tickets.map((t) => {
                  const draft = csatDraft[t._id] || { rating: 0, feedback: '' };
                  const canRate = ['resolved', 'closed'].includes(t.status) && !t.csat?.rating;
                  return (
                    <div key={t._id} className="pcp-item" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '8px' }}>
                        <strong>{t.ticketNumber} — {t.subject}</strong>
                        <span className={`pcp-badge ${t.status === 'resolved' || t.status === 'closed' ? 'ok' : 'warn'}`}>{t.status}</span>
                      </div>
                      <div style={{ fontSize: '12.5px', color: '#475569' }}>{t.description}</div>
                      {t.csat?.rating && (
                        <div style={{ fontSize: '12px', color: '#b45309', fontWeight: 700 }}>
                          <FiStar style={{ verticalAlign: 'middle' }} /> Rated {t.csat.rating}/5 {t.csat.feedback ? `— "${t.csat.feedback}"` : ''}
                        </div>
                      )}
                      {canRate && (
                        <div style={{ width: '100%', paddingTop: '8px', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          <div style={{ fontSize: '12px', fontWeight: 700 }}>Rate our resolution:</div>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                className={`pcp-star-btn ${draft.rating >= star ? 'is-on' : ''}`}
                                onClick={() => setCsatDraft({ ...csatDraft, [t._id]: { ...draft, rating: star } })}
                              >
                                {star}★
                              </button>
                            ))}
                          </div>
                          <div style={{ display: 'flex', gap: '8px' }}>
                            <input
                              className="pcp-input"
                              placeholder="Optional feedback..."
                              value={draft.feedback || ''}
                              onChange={(e) => setCsatDraft({ ...csatDraft, [t._id]: { ...draft, feedback: e.target.value } })}
                            />
                            <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSubmitCsat(t._id)}>Send</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }) : <p style={{ color: '#64748b' }}>No support tickets yet.</p>}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};

export default PublicClientPortal;
