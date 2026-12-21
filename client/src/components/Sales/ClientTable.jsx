import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiEye, FiEdit, FiTrash2, FiMail, FiPhone, FiCalendar, FiBox, FiFileText } from 'react-icons/fi';
import { formatCurrency, formatDate } from '../../utils/format';
import Modal from '../common/Modal';
import '../../styles/employee/employees.css';

const ClientTable = ({
  clients,
  onDelete,
  pagination,
  onPageChange,
  selectedClients = [],
  onSelectClients,
}) => {
  const navigate = useNavigate();
  const [deleteModal, setDeleteModal] = useState({ open: false, client: null });

  const allVisibleSelected = clients.length > 0 && clients.every((c) => selectedClients.includes(c._id));
  const someVisibleSelected = clients.some((c) => selectedClients.includes(c._id)) && !allVisibleSelected;

  const handleSelectAll = (e) => {
    if (!onSelectClients) return;
    if (e.target.checked) {
      const newIds = Array.from(new Set([...selectedClients, ...clients.map((c) => c._id)]));
      onSelectClients(newIds);
    } else {
      const visibleIds = new Set(clients.map((c) => c._id));
      onSelectClients(selectedClients.filter((id) => !visibleIds.has(id)));
    }
  };

  const handleToggleSelect = (id, e) => {
    if (e) e.stopPropagation();
    if (!onSelectClients) return;
    if (selectedClients.includes(id)) {
      onSelectClients(selectedClients.filter((item) => item !== id));
    } else {
      onSelectClients([...selectedClients, id]);
    }
  };

  const confirmDelete = async () => {
    if (deleteModal.client) {
      await onDelete(deleteModal.client._id);
      setDeleteModal({ open: false, client: null });
    }
  };

  const getInitials = (name) => {
    if (!name) return '?';
    return name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return '#10b981';
      case 'inactive': return '#ef4444';
      case 'prospect': return '#f59e0b';
      default: return '#6b7280';
    }
  };

  return (
    <div className="table-container-responsive">
      <table className="table">
        <thead>
          <tr>
            <th style={{ width: '40px', textAlign: 'center' }}>
              <input
                type="checkbox"
                checked={allVisibleSelected}
                ref={(el) => { if (el) el.indeterminate = someVisibleSelected; }}
                onChange={handleSelectAll}
                title="Select all on this page"
                style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#3b82f6' }}
              />
            </th>
            <th>Client</th>
            <th>Company</th>
            <th>Contact Info</th>
            <th>Status</th>
            <th>Paid / Pending</th>
            <th>Assets &amp; Docs</th>
            <th>Created</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {clients.length > 0 ? (
            clients.map((client) => {
              const fin = client.financialSummary || {};
              const paid = Number(fin.totalPaid ?? client.totalRevenue ?? 0);
              const pending = Number(fin.totalPending ?? 0);
              const assetsCount = client.assetsCount ?? client.assets?.length ?? 0;
              const docsCount = client.documentsCount ?? client.documents?.length ?? 0;

              return (
                <tr
                  key={client._id}
                  onClick={() => navigate(`/sales/clients/${client._id}`)}
                  style={{
                    backgroundColor: selectedClients.includes(client._id) ? 'rgba(59, 130, 246, 0.08)' : undefined,
                    transition: 'background-color 0.15s ease',
                    cursor: 'pointer',
                  }}
                >
                  <td style={{ width: '40px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedClients.includes(client._id)}
                      onChange={(e) => handleToggleSelect(client._id, e)}
                      style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#3b82f6' }}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div className="employee-avatar-table">
                        {client.avatar ? (
                          <img src={client.avatar} alt={client.name || 'Client'} />
                        ) : (
                          <span>{getInitials(client.name)}</span>
                        )}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/sales/clients/${client._id}`);
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: 600,
                            color: 'var(--text-main)',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          {client.name || 'N/A'}
                        </button>
                        {client.gstin && (
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                            GST: {client.gstin}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>{client.company || 'N/A'}</td>
                  <td>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {client.phone && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <FiPhone size={12} />
                          <span>{client.phone}</span>
                        </div>
                      )}
                      {client.email && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FiMail size={12} />
                          <span>{client.email}</span>
                        </div>
                      )}
                      {!client.phone && !client.email && 'N/A'}
                    </div>
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: getStatusColor(client.status) + '20',
                        color: getStatusColor(client.status),
                        border: `1px solid ${getStatusColor(client.status)}40`,
                        padding: '4px 12px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '600',
                        textTransform: 'capitalize',
                      }}
                    >
                      {client.status || 'N/A'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12.5px' }}>
                      <span style={{ fontWeight: 700, color: '#059669' }}>
                        Paid: {formatCurrency(paid)}
                      </span>
                      <span style={{ fontWeight: 600, color: pending > 0 ? '#d97706' : 'var(--text-muted)' }}>
                        Due: {formatCurrency(pending)}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '999px', background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5', fontSize: '11.5px', fontWeight: 700 }}>
                        <FiBox size={11} /> {assetsCount}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '999px', background: 'rgba(14, 165, 233, 0.1)', color: '#0284c7', fontSize: '11.5px', fontWeight: 700 }}>
                        <FiFileText size={11} /> {docsCount}
                      </span>
                    </div>
                  </td>
                  <td>
                    {client.createdAt ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                        <FiCalendar size={14} />
                        {formatDate(client.createdAt)}
                      </div>
                    ) : 'N/A'}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => navigate(`/sales/clients/${client._id}`)}
                        title="Open Client 360"
                      >
                        <FiEye />
                      </button>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => navigate(`/sales/clients/${client._id}/edit`)}
                        title="Edit"
                      >
                        <FiEdit />
                      </button>
                      <button
                        className="btn btn-sm"
                        style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fecaca' }}
                        onClick={() => setDeleteModal({ open: true, client })}
                        title="Delete"
                      >
                        <FiTrash2 />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan="9" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                No clients found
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

      <Modal isOpen={deleteModal.open} onClose={() => setDeleteModal({ open: false, client: null })} title="Delete Client">
        <p>Are you sure you want to delete this client?</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
          <button className="btn btn-secondary" onClick={() => setDeleteModal({ open: false, client: null })}>
            Cancel
          </button>
          <button className="btn" style={{ background: '#ef4444', color: 'white' }} onClick={confirmDelete}>
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default ClientTable;
