import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiEdit, FiTrash2, FiEye, FiFile, FiDownload } from 'react-icons/fi';
import { formatCurrency, formatDate } from '../../utils/format';
import { SelectAllCheckbox, RowCheckbox } from '../common/SelectionCheckbox';
import Modal from '../common/Modal';
import { SERVER_ORIGIN } from '../../services/api';
import {
  EXPENSE_SCOPE_LABELS,
  getExpenseCategoryLabel,
  inferExpenseType,
} from '../../constants/expenseCategories';
import '../../styles/finance/expenses.css';

const ExpenseTable = ({
  expenses,
  onDelete,
  onPageChange,
  onLimitChange,
  pagination,
  selectedIds = [],
  allVisibleSelected = false,
  someVisibleSelected = false,
  onSelectAll,
  onToggleSelect,
}) => {
  const navigate = useNavigate();
  const [deleteModal, setDeleteModal] = useState({ open: false, expense: null });
  const hasSelection = typeof onToggleSelect === 'function';

  const handleDelete = (expense) => {
    setDeleteModal({ open: true, expense });
  };

  const confirmDelete = async () => {
    if (deleteModal.expense) {
      await onDelete(deleteModal.expense._id);
      setDeleteModal({ open: false, expense: null });
    }
  };

  const getCategoryLabel = getExpenseCategoryLabel;

  const getStatusBadge = (status) => {
    const statusClass = `status-badge status-badge-${status}`;
    const labels = {
      paid: 'Paid',
      pending: 'Pending',
      approved: 'Approved',
      rejected: 'Rejected',
    };
    return (
      <span className={statusClass}>
        {labels[status] || 'Pending'}
      </span>
    );
  };

  return (
    <div>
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
            <th>Title</th>
            <th>Scope</th>
            <th>Category</th>
            <th>Vendor</th>
            <th>Payment Method</th>
            <th>Amount</th>
            <th>Tax</th>
            <th>Total</th>
            <th>Date</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {expenses.length > 0 ? (
            expenses.map((expense) => (
              <tr
                key={expense._id}
                style={{
                  backgroundColor: hasSelection && selectedIds.includes(expense._id) ? '#eff6ff' : undefined,
                }}
              >
                {hasSelection && (
                  <td style={{ width: '40px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <RowCheckbox
                      checked={selectedIds.includes(expense._id)}
                      onChange={(e) => onToggleSelect(expense._id, e)}
                    />
                  </td>
                )}
                <td>
                  <div className="expense-title-cell">
                    <span className="expense-title">{expense.title}</span>
                    {expense.isRecurring && (
                      <span className="category-badge" style={{ marginLeft: 6 }}>Recurring</span>
                    )}
                    {expense.recurringSource && (
                      <span className="category-badge" style={{ marginLeft: 6 }}>Recurring entry</span>
                    )}
                    {expense.isRecurring && expense.nextRecurringDate && (
                      <small style={{ display: 'block', color: '#64748b' }}>
                        Next bill: {formatDate(expense.nextRecurringDate)}
                      </small>
                    )}
                    {expense.reference && (
                      <small style={{ display: 'block', color: '#64748b' }}>Ref: {expense.reference}</small>
                    )}
                    {expense.receipt && (
                      <div className="receipt-actions-inline">
                        {(() => {
                          const apiUrl = SERVER_ORIGIN;
                          const receiptUrl = expense.receipt.url?.startsWith('http')
                            ? expense.receipt.url
                            : expense.receipt.url?.startsWith('/')
                              ? `${apiUrl}${expense.receipt.url}`
                              : `${apiUrl}/uploads/expenses/${expense.receipt.url || expense.receipt.name}`;
                          return (
                            <>
                              <a
                                href={receiptUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-icon-small"
                                title="Preview Receipt"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <FiEye />
                              </a>
                              <a
                                href={receiptUrl}
                                download
                                className="btn-icon-small"
                                title="Download Receipt"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <FiDownload />
                              </a>
                            </>
                          );
                        })()}
                      </div>
                    )}
                  </div>
                </td>
                <td>{EXPENSE_SCOPE_LABELS[inferExpenseType(expense.category, expense.relatedDeal, expense.expenseType)]}</td>
                <td>
                  <span className="category-badge">{getCategoryLabel(expense.category)}</span>
                </td>
                <td>{expense.vendor || 'N/A'}</td>
                <td>{expense.paymentMethod || 'Bank Transfer'}</td>
                <td className="amount">{formatCurrency(expense.amount || 0)}</td>
                <td className="tax">{formatCurrency(expense.tax || 0)}</td>
                <td className="total-amount">{formatCurrency(expense.total || (Number(expense.amount || 0) + Number(expense.tax || 0)))}</td>
                <td>{formatDate(expense.date)}</td>
                <td>{getStatusBadge(expense.status)}</td>
                <td className="actions">
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                    <button
                      className="btn-icon"
                      onClick={() => navigate(`/finance/expenses/${expense._id}`)}
                      title="View"
                    >
                      <FiEye />
                    </button>
                    <button
                      className="btn-icon btn-icon-danger"
                      onClick={() => handleDelete(expense)}
                      title="Delete"
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={hasSelection ? 12 : 11} className="text-center empty-state">
                No expenses found
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {pagination && (
        <div className="expense-pagination" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '16px 4px', flexWrap: 'wrap' }}>
          <span>
            Showing {pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1}
            {'–'}{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', maxWidth: '100%' }}>
            <label htmlFor="expense-page-size">Rows</label>
            <select
              id="expense-page-size"
              value={pagination.limit}
              onChange={(event) => onLimitChange?.(Number(event.target.value))}
            >
              {[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
            <button type="button" className="btn btn-secondary btn-sm" disabled={pagination.page <= 1} onClick={() => onPageChange?.(pagination.page - 1)}>
              Previous
            </button>
            <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
            <button type="button" className="btn btn-secondary btn-sm" disabled={pagination.page >= pagination.pages} onClick={() => onPageChange?.(pagination.page + 1)}>
              Next
            </button>
          </div>
        </div>
      )}

      <Modal isOpen={deleteModal.open} onClose={() => setDeleteModal({ open: false, expense: null })} title="Delete Expense">
        <p>Are you sure you want to delete this expense?</p>
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={() => setDeleteModal({ open: false, expense: null })}>
            Cancel
          </button>
          <button className="btn btn-error" onClick={confirmDelete}>
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default ExpenseTable;









