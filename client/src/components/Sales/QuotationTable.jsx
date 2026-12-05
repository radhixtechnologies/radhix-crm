import { useNavigate } from 'react-router-dom';
import { FiEye, FiEdit, FiMail, FiDollarSign, FiCalendar, FiFileText, FiSend, FiTrash2 } from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { formatCurrency, formatDate } from '../../utils/format';
import { SelectAllCheckbox, RowCheckbox } from '../common/SelectionCheckbox';
import '../../styles/sales/sales-tables.css';

const QuotationTable = ({
    quotations,
    pagination,
    onPageChange,
    onDelete,
    selectedIds = [],
    allVisibleSelected = false,
    someVisibleSelected = false,
    onSelectAll,
    onToggleSelect,
}) => {
    const navigate = useNavigate();
    const hasSelection = typeof onToggleSelect === 'function';

    const handleSendQuotation = async (id) => {
        try {
            await salesService.sendQuotation(id);
            alert('Quotation sent to client successfully');
        } catch {
            alert('Failed to send quotation');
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

    return (
        <div className="table-container-responsive">
            <table className="table">
                <thead>
                    <tr>
                        {hasSelection && (
                            <th style={{ width: '40px', textAlign: 'center' }}>
                                <SelectAllCheckbox
                                    checked={allVisibleSelected}
                                    indeterminate={someVisibleSelected}
                                    onChange={onSelectAll}
                                />
                            </th>
                        )}
                        <th>Quotation #</th>
                        <th>Client</th>
                        <th>Title</th>
                        <th>Issue Date</th>
                        <th>Valid Until</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>
                <tbody>
                    {quotations.length > 0 ? (
                        quotations.map((quote) => (
                            <tr
                                key={quote._id}
                                style={{
                                    backgroundColor: hasSelection && selectedIds.includes(quote._id) ? '#eff6ff' : undefined,
                                }}
                            >
                                {hasSelection && (
                                    <td style={{ width: '40px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                        <RowCheckbox
                                            checked={selectedIds.includes(quote._id)}
                                            onChange={(e) => onToggleSelect(quote._id, e)}
                                        />
                                    </td>
                                )}
                                <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                        <FiFileText size={14} style={{ color: 'var(--text-muted)' }} />
                                        <span style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: '500' }}>
                                            {quote.quotationNumber || quote.quoteNumber}
                                        </span>
                                    </div>
                                </td>
                                <td>
                                    <span style={{ fontWeight: '500' }}>{quote.client?.name || quote.customClientDetails?.name || 'N/A'}</span>
                                </td>
                                <td>{quote.quotationName || quote.title || 'N/A'}</td>
                                <td>
                                    {(quote.quotationDate || quote.issueDate) ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                                            <FiCalendar size={14} />
                                            {formatDate(quote.quotationDate || quote.issueDate)}
                                        </div>
                                    ) : 'N/A'}
                                </td>
                                <td>
                                    {(quote.priceValidUntil || quote.validUntil) ? (
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                                            <FiCalendar size={14} />
                                            {formatDate(quote.priceValidUntil || quote.validUntil)}
                                        </div>
                                    ) : 'N/A'}
                                </td>
                                <td>
                                    <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>
                                        {formatCurrency(quote.grandTotal ?? quote.total ?? 0)}
                                    </span>
                                </td>
                                <td>
                                    <span
                                        className="badge"
                                        style={{
                                            backgroundColor: getStatusColor(quote.status) + '20',
                                            color: getStatusColor(quote.status),
                                            border: `1px solid ${getStatusColor(quote.status)}40`,
                                            padding: '4px 12px',
                                            borderRadius: '6px',
                                            fontSize: '12px',
                                            fontWeight: '500',
                                            textTransform: 'capitalize'
                                        }}
                                    >
                                        {quote.status || 'Draft'}
                                    </span>
                                </td>
                                <td>
                                    <div className="action-buttons-group">
                                        <button
                                            className="btn btn-sm btn-secondary"
                                            onClick={() => navigate(`/sales/quotations/${quote._id}`)}
                                            title="View"
                                        >
                                            <FiEye />
                                        </button>
                                        <button
                                            className="btn btn-sm btn-secondary"
                                            onClick={() => navigate(`/sales/quotations/${quote._id}/edit`)}
                                            title="Edit"
                                        >
                                            <FiEdit />
                                        </button>
                                        {quote.status === 'draft' && (
                                            <button
                                                className="btn btn-sm"
                                                style={{ background: '#dbeafe', color: '#2563eb', border: '1px solid #bfdbfe' }}
                                                onClick={() => handleSendQuotation(quote._id)}
                                                title="Send to Client"
                                            >
                                                <FiSend />
                                            </button>
                                        )}
                                        {typeof onDelete === 'function' && (
                                            <button
                                                className="btn btn-sm"
                                                style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fecaca' }}
                                                onClick={() => onDelete(quote._id)}
                                                title="Delete"
                                            >
                                                <FiTrash2 />
                                            </button>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        ))
                    ) : (
                        <tr>
                            <td colSpan={hasSelection ? 9 : 8} style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                                No quotations found
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>

            {pagination && pagination.pages > 1 && (
                <div className="pagination" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '20px', borderTop: '1px solid var(--border)' }}>
                    <button
                        className="btn btn-sm btn-secondary"
                        disabled={pagination.page === 1}
                        onClick={() => onPageChange(pagination.page - 1)}
                    >
                        Previous
                    </button>
                    <span style={{ fontSize: '14px', color: 'var(--text-muted)' }}>
                        Page {pagination.page} of {pagination.pages}
                    </span>
                    <button
                        className="btn btn-sm btn-secondary"
                        disabled={pagination.page === pagination.pages}
                        onClick={() => onPageChange(pagination.page + 1)}
                    >
                        Next
                    </button>
                </div>
            )}
        </div>
    );
};

export default QuotationTable;
