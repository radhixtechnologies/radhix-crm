import { useCallback, useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FiEdit, FiX, FiCalendar, FiDollarSign, FiFileText, FiUser, FiMail, FiPhone, FiMapPin, FiClock, FiCheckCircle, FiPrinter, FiDownload, FiShare2, FiExternalLink, FiCopy } from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { growthService } from '../../services/growthService';
import { formatCurrency, formatDate } from '../../utils/format';
import api, { SERVER_ORIGIN } from '../../services/api';
import { toast } from '../../utils/toast';
import Loader from '../../components/common/Loader';
import '../../styles/sales/quotation-view.css';

const QuotationDetails = () => {
    const navigate = useNavigate();
    const { id } = useParams();
    const [quotation, setQuotation] = useState(null);
    const [loading, setLoading] = useState(true);
    const [sharingLink, setSharingLink] = useState(false);
    const [shareFeedback, setShareFeedback] = useState('');
    const [convertingInvoice, setConvertingInvoice] = useState(false);
    const [savingRevision, setSavingRevision] = useState(false);
    const API_URL = SERVER_ORIGIN;

    const handleSaveRevision = async () => {
        if (!quotation) return;
        const note = window.prompt(`Revision note for v${quotation.version || 1} (optional):`, `Saved before editing v${(quotation.version || 1) + 1}`);
        if (note === null) return;
        setSavingRevision(true);
        try {
            const res = await api.post(`/sales/quotations/${id}/revision`, { note });
            if (res.data?.success) {
                setQuotation(res.data.data);
                toast.success(res.data.message || 'Revision saved!');
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to save revision');
        } finally {
            setSavingRevision(false);
        }
    };

    const fetchQuotation = useCallback(async () => {
        try {
            setLoading(true);
            const res = await salesService.getQuotation(id);
            if (res.data.success) {
                setQuotation(res.data.data);
            } else {
                toast.error('Failed to fetch quotation');
                navigate('/sales/proposals?tab=quotations');
            }
        } catch (error) {
            console.error('Error fetching quotation:', error);
            toast.error('Error loading quotation');
            navigate('/sales/proposals?tab=quotations');
        } finally {
            setLoading(false);
        }
    }, [id, navigate]);

    useEffect(() => {
        fetchQuotation();
    }, [fetchQuotation, id]);

    const handlePrint = async () => {
        const printWindow = window.open('about:blank', '_blank');
        if (!printWindow) {
            toast.warning('Please allow pop-ups to open the quotation for printing');
            return;
        }

        try {
            const res = await salesService.generateQuotationPDF(id);
            const pdfUrl = res.data?.data?.pdfUrl;
            if (!res.data?.success || !pdfUrl) {
                throw new Error('Quotation PDF was not generated');
            }
            printWindow.location.href = `${API_URL}${pdfUrl}`;
        } catch (error) {
            console.error('Error preparing quotation for printing:', error);
            printWindow.close();
            toast.error('Failed to prepare quotation for printing');
        }
    };

    const handleGeneratePDF = async () => {
        try {
            const res = await salesService.generateQuotationPDF(id);
            if (res.data.success) {
                toast.success('PDF generated successfully!');
                fetchQuotation();
            }
        } catch (error) {
            console.error('Error generating PDF:', error);
            toast.error('Failed to generate PDF');
        }
    };

    const handleSendEmail = async () => {
        try {
            const res = await salesService.sendQuotation(id);
            if (res.data.success) {
                if (res.data.emailSent === false) {
                    toast.warning(res.data.message || 'Quotation marked sent, but email could not be delivered.');
                } else {
                    toast.success('Quotation sent to client email!');
                }
                fetchQuotation();
            }
        } catch (error) {
            console.error('Error sending email:', error);
            toast.error(error?.response?.data?.message || 'Failed to send email');
        }
    };

    const handleShareClientPortal = async () => {
        try {
            setSharingLink(true);
            const res = await growthService.shareQuotationLink(id);
            if (res.data?.success) {
                const fullUrl = `${window.location.origin}${res.data.sharePath}`;
                try {
                    await navigator.clipboard.writeText(fullUrl);
                    setShareFeedback(`Client Portal Link copied: ${fullUrl}`);
                } catch {
                    setShareFeedback(`Client Portal Link ready: ${fullUrl}`);
                }
                setTimeout(() => setShareFeedback(''), 6000);
                await fetchQuotation();
            }
        } catch (error) {
            console.error('Error generating public quotation link:', error);
            toast.error(error.response?.data?.message || 'Failed to generate client share link');
        } finally {
            setSharingLink(false);
        }
    };

    const handleConvertToInvoice = async () => {
        if (!quotation) return;
        if (quotation.convertedToInvoice) {
            navigate(`/finance/invoices/${quotation.convertedToInvoice}`);
            return;
        }
        if (!window.confirm(`Convert Quotation ${quotation.quotationNumber} into a GST Invoice?`)) return;
        try {
            setConvertingInvoice(true);
            const res = await growthService.convertQuotationToInvoice(id);
            if (res.data?.success && res.data.data?._id) {
                toast.success(res.data.message || 'GST Invoice created successfully!');
                navigate(`/finance/invoices/${res.data.data._id}`);
            } else {
                toast.error(res.data?.message || 'Could not convert quotation to GST invoice.');
            }
        } catch (error) {
            console.error('Error converting quotation to invoice:', error);
            toast.error(error.response?.data?.message || 'Failed to convert quotation to GST invoice');
        } finally {
            setConvertingInvoice(false);
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'accepted': return '#10b981';
            case 'rejected': return '#ef4444';
            case 'sent': return '#f59e0b';
            case 'draft': return '#6b7280';
            case 'expired': return '#dc2626';
            default: return '#6b7280';
        }
    };

    if (loading) return <div className="page-container"><Loader /></div>;
    if (!quotation) return <div className="page-container">Quotation not found</div>;

    // Calculate totals
    let subtotal = 0;
    let lineItemDiscount = 0;
    quotation.items?.forEach(item => {
        const total = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
        subtotal += total;
        lineItemDiscount += (total * (parseFloat(item.discount) || 0) / 100);
    });

    let totalDiscount = lineItemDiscount;
    if (quotation.discountType === 'percentage') {
        totalDiscount += (subtotal - lineItemDiscount) * (parseFloat(quotation.discountValue) || 0) / 100;
    } else if (quotation.discountType === 'fixed') {
        totalDiscount += parseFloat(quotation.discountValue) || 0;
    }

    const taxableAmount = Math.max(0, subtotal - totalDiscount);
    let taxAmount = 0;
    if (!quotation.taxInclusive) {
        taxAmount = taxableAmount * (parseFloat(quotation.taxRate) || 0) / 100;
    } else {
        taxAmount = taxableAmount - (taxableAmount / (1 + (parseFloat(quotation.taxRate) || 0) / 100));
    }

    const grandTotal = quotation.taxInclusive ? taxableAmount : (taxableAmount + taxAmount);

    return (
        <div className="page-container">
            <div className="quotation-view-container">
                {/* Header with Tabs */}
                <div className="quotation-view-header">
                    {/* Title and Actions Row */}
                    <div className="quotation-view-header-top">
                        <div className="quotation-view-header-left">
                            <div className="quotation-view-title">
                                <FiFileText size={24} />
                                <h1>{quotation.quotationName || 'Quotation'}</h1>
                            </div>
                            <span
                                className="quotation-view-status-badge"
                                style={{
                                    backgroundColor: getStatusColor(quotation.status) + '20',
                                    color: getStatusColor(quotation.status),
                                    border: `1px solid ${getStatusColor(quotation.status)}40`
                                }}
                            >
                                {quotation.status?.toUpperCase() || 'DRAFT'} · v{quotation.version || 1}
                            </span>
                            {(quotation.viewCount > 0 || quotation.totalViewSeconds > 0) && (
                                <span
                                    style={{
                                        fontSize: 12,
                                        fontWeight: 700,
                                        padding: '4px 10px',
                                        borderRadius: 999,
                                        background: '#eef2ff',
                                        color: '#4338ca',
                                        border: '1px solid #c7d2fe',
                                    }}
                                >
                                    Viewed {quotation.viewCount || 0}× · {Math.floor((quotation.totalViewSeconds || 0) / 60)}m {(quotation.totalViewSeconds || 0) % 60}s
                                </span>
                            )}
                        </div>
                        <div className="quotation-view-header-actions no-print">
                            <button className="btn btn-secondary" onClick={handleSaveRevision} disabled={savingRevision}>
                                <FiCopy /> {savingRevision ? 'Saving...' : `Save as v${(quotation.version || 1) + 1}`}
                            </button>
                            <button className="btn btn-secondary" onClick={handlePrint}>
                                <FiPrinter /> Print
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={() => navigate(`/sales/quotations/${id}/edit`)}
                            >
                                <FiEdit /> Edit
                            </button>
                            <button className="btn btn-secondary" onClick={handleGeneratePDF}>
                                <FiFileText /> Generate PDF
                            </button>
                            <button className="btn btn-secondary" onClick={handleSendEmail}>
                                <FiMail /> Send Email
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleShareClientPortal}
                                disabled={sharingLink}
                                style={{ background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)', border: 'none' }}
                            >
                                <FiShare2 /> {sharingLink ? 'Sharing...' : 'Share Client Link'}
                            </button>
                            <button
                                className="btn btn-primary"
                                onClick={handleConvertToInvoice}
                                disabled={convertingInvoice}
                                style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #2563eb 100%)', border: 'none' }}
                            >
                                <FiDollarSign /> {quotation.convertedToInvoice ? 'View Invoice' : convertingInvoice ? 'Converting...' : 'Convert to Invoice'}
                            </button>
                            {quotation.pdfUrl && (
                                <a
                                    href={`${API_URL}${quotation.pdfUrl}`}
                                    download={`quotation_${quotation.quotationNumber || id}.pdf`}
                                    className="btn btn-primary"
                                    style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: '8px' }}
                                >
                                    <FiDownload /> Download PDF
                                </a>
                            )}
                            <button
                                className="btn btn-secondary"
                                onClick={() => navigate('/sales/proposals?tab=quotations')}
                            >
                                <FiX /> Close
                            </button>
                        </div>
                    </div>
                </div>

                {/* Main Content */}
                <div className="quotation-view-content">
                    {Array.isArray(quotation.revisions) && quotation.revisions.length > 0 && (
                        <div
                            className="no-print"
                            style={{
                                background: 'var(--surface, #f8fafc)',
                                border: '1px solid var(--border, #e2e8f0)',
                                borderRadius: 10,
                                padding: '10px 14px',
                                marginBottom: 14,
                                fontSize: 12.5,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 10,
                                flexWrap: 'wrap',
                            }}
                        >
                            <strong>Revisions:</strong>
                            {quotation.revisions.map((rev, i) => (
                                <span
                                    key={`${rev.version}-${i}`}
                                    title={rev.note || ''}
                                    style={{
                                        padding: '3px 9px',
                                        borderRadius: 999,
                                        background: '#eef2ff',
                                        color: '#3730a3',
                                        fontWeight: 600,
                                    }}
                                >
                                    v{rev.version} · {formatCurrency(rev.grandTotal || 0)}
                                </span>
                            ))}
                        </div>
                    )}
                    {(shareFeedback || quotation.publicToken) && (
                        <div
                            className="no-print"
                            style={{
                                background: quotation.status === 'accepted' ? '#f0fdf4' : '#eff6ff',
                                border: `1px solid ${quotation.status === 'accepted' ? '#86efac' : '#bfdbfe'}`,
                                borderRadius: '10px',
                                padding: '12px 16px',
                                marginBottom: '18px',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: '10px',
                                fontSize: '13.5px',
                                color: '#0f172a',
                            }}
                        >
                            <div>
                                <strong>{shareFeedback || 'Client Approval & UPI Payment Portal:'}</strong>{' '}
                                {quotation.publicToken && (
                                    <a
                                        href={`/quote/${quotation.publicToken}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        style={{ color: '#2563eb', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px', marginLeft: '6px' }}
                                    >
                                        Open Client Link <FiExternalLink size={13} />
                                    </a>
                                )}
                                {quotation.clientSignature?.signedByName && (
                                    <div style={{ fontSize: '12px', color: '#166534', marginTop: '3px' }}>
                                        Signed by {quotation.clientSignature.signedByName} on {formatDate(quotation.clientSignature.signedAt)}
                                    </div>
                                )}
                                {quotation.clientSignature?.signatureDataUrl && (
                                    <img
                                        src={quotation.clientSignature.signatureDataUrl}
                                        alt="Client signature"
                                        style={{
                                            marginTop: '8px',
                                            maxHeight: '64px',
                                            background: '#fff',
                                            padding: '4px',
                                            borderRadius: '6px',
                                            border: '1px solid #cbd5e1',
                                        }}
                                    />
                                )}
                                {quotation.clientFeedback && (
                                    <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                                        Client Note: &ldquo;{quotation.clientFeedback}&rdquo;
                                    </div>
                                )}
                            </div>
                            {quotation.publicToken && (
                                <button
                                    type="button"
                                    className="btn btn-sm btn-secondary"
                                    onClick={() => navigator.clipboard.writeText(`${window.location.origin}/quote/${quotation.publicToken}`)}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                >
                                    <FiCopy size={13} /> Copy Link
                                </button>
                            )}
                        </div>
                    )}
                    {/* Basic Information Section */}
                    <section className="quotation-view-section">
                        <h2 className="quotation-view-section-title">Basic Information</h2>
                        <div className="quotation-view-grid">
                            <div className="quotation-view-field">
                                <label><FiFileText size={16} /> Quotation Number</label>
                                <p>{quotation.quotationNumber || 'N/A'}</p>
                            </div>
                            <div className="quotation-view-field">
                                <label><FiCalendar size={16} /> Quotation Date</label>
                                <p>{quotation.quotationDate ? formatDate(quotation.quotationDate) : 'N/A'}</p>
                            </div>
                            <div className="quotation-view-field">
                                <label><FiClock size={16} /> Valid Until</label>
                                <p>{quotation.priceValidUntil ? formatDate(quotation.priceValidUntil) : 'N/A'}</p>
                            </div>
                            <div className="quotation-view-field">
                                <label><FiDollarSign size={16} /> Currency</label>
                                <p>{quotation.currency || 'INR'}</p>
                            </div>
                            {quotation.deal && (
                                <div className="quotation-view-field">
                                    <label><FiExternalLink size={16} /> Linked Deal</label>
                                    <p>
                                        <button
                                            type="button"
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', fontWeight: 700, cursor: 'pointer' }}
                                            onClick={() => navigate(`/sales/deals/${quotation.deal?._id || quotation.deal}`)}
                                        >
                                            {quotation.deal?.title || quotation.deal?.name || 'View Deal →'}
                                        </button>
                                    </p>
                                </div>
                            )}
                            {quotation.convertedToInvoice && (
                                <div className="quotation-view-field">
                                    <label><FiCheckCircle size={16} /> Converted Invoice</label>
                                    <p>
                                        <button
                                            type="button"
                                            style={{ background: 'none', border: 'none', padding: 0, color: '#059669', fontWeight: 700, cursor: 'pointer' }}
                                            onClick={() => navigate(`/finance/invoices/${quotation.convertedToInvoice?._id || quotation.convertedToInvoice}`)}
                                        >
                                            View GST Invoice →
                                        </button>
                                    </p>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* Client Information Section */}
                    <section className="quotation-view-section">
                        <h2 className="quotation-view-section-title">Client Information</h2>
                        {quotation.client ? (
                            <div className="quotation-view-grid">
                                <div className="quotation-view-field">
                                    <label><FiUser size={16} /> Client Name</label>
                                    <p>{quotation.client.name || 'N/A'}</p>
                                </div>
                                <div className="quotation-view-field">
                                    <label><FiMail size={16} /> Email</label>
                                    <p>{quotation.client.email || 'N/A'}</p>
                                </div>
                                <div className="quotation-view-field">
                                    <label><FiPhone size={16} /> Phone</label>
                                    <p>{quotation.client.phone || 'N/A'}</p>
                                </div>
                                {quotation.contact && (
                                    <div className="quotation-view-field">
                                        <label><FiUser size={16} /> Contact Person</label>
                                        <p>{quotation.contact.firstName} {quotation.contact.lastName}</p>
                                    </div>
                                )}
                            </div>
                        ) : quotation.customClientDetails ? (
                            <div className="quotation-view-grid">
                                <div className="quotation-view-field">
                                    <label><FiUser size={16} /> Client Name</label>
                                    <p>{quotation.customClientDetails.name || 'N/A'}</p>
                                </div>
                                <div className="quotation-view-field">
                                    <label><FiMail size={16} /> Email</label>
                                    <p>{quotation.customClientDetails.email || 'N/A'}</p>
                                </div>
                                <div className="quotation-view-field">
                                    <label><FiPhone size={16} /> Phone</label>
                                    <p>{quotation.customClientDetails.phone || 'N/A'}</p>
                                </div>
                                <div className="quotation-view-field quotation-view-field-full">
                                    <label><FiMapPin size={16} /> Address</label>
                                    <p>{quotation.customClientDetails.address || 'N/A'}</p>
                                </div>
                            </div>
                        ) : (
                            <p className="quotation-view-empty">No client information available</p>
                        )}
                    </section>

                    {/* Deliverables Section */}
                    {quotation.deliverables && quotation.deliverables.length > 0 && (
                        <section className="quotation-view-section">
                            <h2 className="quotation-view-section-title">Deliverables</h2>
                            <div className="quotation-view-table-wrapper">
                                <table className="quotation-view-table">
                                    <thead>
                                        <tr>
                                            <th>Deliverable</th>
                                            <th>Description</th>
                                            <th>Timeline</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {quotation.deliverables.map((item, idx) => (
                                            <tr key={idx}>
                                                <td><strong>{item.name || 'N/A'}</strong></td>
                                                <td>{item.description || 'N/A'}</td>
                                                <td>{item.customTimelineText || 'N/A'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                            {quotation.deliveryTimeline && (
                                <div className="quotation-view-highlight">
                                    <FiClock size={18} />
                                    <div>
                                        <strong>Total Project Duration</strong>
                                        <p>{quotation.deliveryTimeline}</p>
                                    </div>
                                </div>
                            )}
                        </section>
                    )}

                    {/* Standalone Total Project Duration */}
                    {quotation.deliveryTimeline && (!quotation.deliverables || quotation.deliverables.length === 0) && (
                        <section className="quotation-view-section">
                            <div className="quotation-view-highlight" style={{ marginTop: 0 }}>
                                <FiClock size={18} />
                                <div>
                                    <strong>Total Project Duration</strong>
                                    <p>{quotation.deliveryTimeline}</p>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Extra Requirements Section */}
                    {quotation.extraRequirements && quotation.extraRequirements.length > 0 && (
                        <section className="quotation-view-section">
                            <h2 className="quotation-view-section-title">Extra Requirements</h2>
                            <div className="quotation-view-table-wrapper">
                                <table className="quotation-view-table">
                                    <thead>
                                        <tr>
                                            <th>Requirement</th>
                                            <th>Description</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {quotation.extraRequirements.map((item, idx) => (
                                            <tr key={idx}>
                                                <td><strong>{item.name || 'N/A'}</strong></td>
                                                <td>{item.description || 'N/A'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>
                    )}

                    {/* Standalone Total Project Duration */}
                    {quotation.deliveryTimeline && (!quotation.deliverables || quotation.deliverables.length === 0) && (
                        <section className="quotation-view-section">
                            <div className="quotation-view-highlight" style={{ marginTop: 0 }}>
                                <FiClock size={18} />
                                <div>
                                    <strong>Total Project Duration</strong>
                                    <p>{quotation.deliveryTimeline}</p>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Cost Breakdown Section */}
                    <section className="quotation-view-section">
                        <h2 className="quotation-view-section-title">Cost Breakdown</h2>
                        {quotation.items && quotation.items.length > 0 ? (
                            <>
                                <div className="quotation-view-table-wrapper">
                                    <table className="quotation-view-table">
                                        <thead>
                                            <tr>
                                                <th>Item / Deliverable</th>
                                                <th style={{ textAlign: 'center' }}>Quantity</th>
                                                <th style={{ textAlign: 'right' }}>Unit Price</th>
                                                <th style={{ textAlign: 'right' }}>Discount %</th>
                                                <th style={{ textAlign: 'right' }}>Total</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {quotation.items.map((item, idx) => {
                                                const itemTotal = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
                                                const itemDiscount = itemTotal * (parseFloat(item.discount) || 0) / 100;
                                                const itemNet = itemTotal - itemDiscount;
                                                return (
                                                    <tr key={idx}>
                                                        <td><strong>{item.itemName || item.description || 'N/A'}</strong></td>
                                                        <td style={{ textAlign: 'center' }}>{item.quantity || 0}</td>
                                                        <td style={{ textAlign: 'right' }}>{formatCurrency(item.unitPrice || 0, quotation.currency)}</td>
                                                        <td style={{ textAlign: 'right' }}>{item.discount || 0}%</td>
                                                        <td style={{ textAlign: 'right', fontWeight: '600' }}>{formatCurrency(itemNet, quotation.currency)}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Totals Summary */}
                                <div className="quotation-view-totals">
                                    <div className="quotation-view-totals-row">
                                        <span>Subtotal</span>
                                        <span>{formatCurrency(subtotal, quotation.currency)}</span>
                                    </div>
                                    {totalDiscount > 0 && (
                                        <div className="quotation-view-totals-row" style={{ color: '#dc2626' }}>
                                            <span>Total Discount</span>
                                            <span>- {formatCurrency(totalDiscount, quotation.currency)}</span>
                                        </div>
                                    )}
                                    <div className="quotation-view-totals-row">
                                        <span>Tax ({quotation.taxRate || 0}%)</span>
                                        <span>{formatCurrency(taxAmount, quotation.currency)}</span>
                                    </div>
                                    <div className="quotation-view-totals-row quotation-view-totals-grand">
                                        <span>Grand Total</span>
                                        <span>{formatCurrency(grandTotal, quotation.currency)}</span>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <p className="quotation-view-empty">No cost items added</p>
                        )}
                    </section>

                    {/* Custom Fields Section */}
                    {quotation.customFields && quotation.customFields.length > 0 && (
                        <section className="quotation-view-section">
                            <h2 className="quotation-view-section-title">Additional Information</h2>
                            <div className="quotation-view-grid">
                                {quotation.customFields.map((field, idx) => (
                                    <div key={idx} className="quotation-view-field">
                                        <label><FiCheckCircle size={16} /> {field.fieldName}</label>
                                        <p>{field.fieldValue || 'N/A'}</p>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Standalone Total Project Duration */}
                    {quotation.deliveryTimeline && (!quotation.deliverables || quotation.deliverables.length === 0) && (
                        <section className="quotation-view-section">
                            <div className="quotation-view-highlight" style={{ marginTop: 0 }}>
                                <FiClock size={18} />
                                <div>
                                    <strong>Total Project Duration</strong>
                                    <p>{quotation.deliveryTimeline}</p>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Payment Terms Section */}
                    {quotation.paymentTerms && (
                        <section className="quotation-view-section">
                            <h2 className="quotation-view-section-title">Payment Terms</h2>
                            <div className="quotation-view-text-content">
                                <p>{quotation.paymentTerms}</p>
                            </div>
                        </section>
                    )}

                    {/* Standalone Total Project Duration */}
                    {quotation.deliveryTimeline && (!quotation.deliverables || quotation.deliverables.length === 0) && (
                        <section className="quotation-view-section">
                            <div className="quotation-view-highlight" style={{ marginTop: 0 }}>
                                <FiClock size={18} />
                                <div>
                                    <strong>Total Project Duration</strong>
                                    <p>{quotation.deliveryTimeline}</p>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Notes Section */}
                    {quotation.notes && (
                        <section className="quotation-view-section">
                            <h2 className="quotation-view-section-title">Notes</h2>
                            <div className="quotation-view-text-content">
                                <p>{quotation.notes}</p>
                            </div>
                        </section>
                    )}

                    {/* Standalone Total Project Duration */}
                    {quotation.deliveryTimeline && (!quotation.deliverables || quotation.deliverables.length === 0) && (
                        <section className="quotation-view-section">
                            <div className="quotation-view-highlight" style={{ marginTop: 0 }}>
                                <FiClock size={18} />
                                <div>
                                    <strong>Total Project Duration</strong>
                                    <p>{quotation.deliveryTimeline}</p>
                                </div>
                            </div>
                        </section>
                    )}
                </div>
            </div>
        </div>
    );
};

export default QuotationDetails;
