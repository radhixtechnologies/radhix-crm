import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiUsers, FiCheckCircle, FiXCircle, FiTarget, FiAlertCircle } from 'react-icons/fi';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import ClientTable from '../../components/Sales/ClientTable';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import { formatCurrency } from '../../utils/format';
import '../../styles/employee/timesheets.css';

const ClientList = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [summary, setSummary] = useState({ totalClients: 0, activeCount: 0, inactiveCount: 0, prospectCount: 0, totalRevenue: 0 });
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeFilters, setActiveFilters] = useState({ status: '', sortBy: 'newest' });

  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 0 });
  const [selectedClients, setSelectedClients] = useState([]);
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [forceDeleteModal, setForceDeleteModal] = useState({
    open: false,
    isBulk: false,
    targetId: null,
    ids: [],
    message: '',
    blockedClients: [],
  });

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchClients = useCallback(async (isInitialLoad = false) => {
    try {
      if (isInitialLoad) setInitialLoading(true);
      else setLoading(true);

      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: debouncedSearch,
        ...activeFilters,
      };
      Object.keys(params).forEach((key) => {
        if (params[key] === '' || params[key] === null || params[key] === undefined) delete params[key];
      });

      const res = await salesService.getClients(params);
      const normalized = normalizeSalesListResponse(res);
      if (normalized.success) {
        const rows = normalized.data || [];
        setClients(rows);
        if (normalized.summary) {
          setSummary(normalized.summary);
        } else {
          setSummary({
            totalClients: normalized.total,
            activeCount: rows.filter((c) => c.status === 'active').length,
            inactiveCount: rows.filter((c) => c.status === 'inactive').length,
            prospectCount: rows.filter((c) => c.status === 'prospect').length,
            totalRevenue: rows.reduce((s, c) => s + (Number(c.totalRevenue) || 0), 0),
          });
        }
        setPagination((prev) => ({
          ...prev,
          page: normalized.page,
          limit: normalized.limit,
          total: normalized.total,
          pages: normalized.pages,
        }));
      }
    } catch (error) {
      console.error('Error fetching clients:', error);
    } finally {
      if (isInitialLoad) setInitialLoading(false);
      else setLoading(false);
    }
  }, [debouncedSearch, activeFilters, pagination.page, pagination.limit]);

  useEffect(() => {
    fetchClients(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initialLoading) fetchClients(false);
  }, [debouncedSearch, activeFilters, pagination.page, fetchClients, initialLoading]);

  const applyFilterPatch = (patch) => {
    setActiveFilters((prev) => ({ ...prev, ...patch }));
    setPagination((prev) => ({ ...prev, page: 1 }));
    setSelectedClients([]);
  };

  const handleClearFilters = () => {
    setActiveFilters({ status: '', sortBy: 'newest' });
    setSearchQuery('');
    setDebouncedSearch('');
    setPagination((prev) => ({ ...prev, page: 1 }));
    setSelectedClients([]);
  };

  const showFeedback = (type, message) => {
    setFeedback({ type, message });
    setTimeout(() => {
      setFeedback((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const handleDelete = async (id) => {
    try {
      await salesService.deleteClient(id, false);
      setSelectedClients((prev) => prev.filter((item) => item !== id));
      showFeedback('success', 'Client deleted successfully.');
      fetchClients(false);
    } catch (error) {
      const data = error?.response?.data;
      if (data?.code === 'ACTIVE_DEALS_EXIST') {
        setForceDeleteModal({
          open: true,
          isBulk: false,
          targetId: id,
          ids: [],
          message: data.message || 'This client has active open deals.',
          blockedClients: [],
        });
      } else {
        showFeedback('error', data?.message || 'Failed to delete client');
      }
    }
  };

  const handleBulkDelete = async () => {
    if (selectedClients.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedClients.length} selected client(s)?`)) return;
    try {
      setBulkProcessing(true);
      const res = await salesService.bulkDeleteClients(selectedClients, false);
      setSelectedClients([]);
      showFeedback('success', res?.data?.message || 'Selected clients deleted successfully.');
      fetchClients(false);
    } catch (err) {
      console.error('Error deleting clients:', err);
      const data = err?.response?.data;
      if (data?.code === 'ACTIVE_DEALS_EXIST') {
        setForceDeleteModal({
          open: true,
          isBulk: true,
          targetId: null,
          ids: [...selectedClients],
          message: data.message || 'Some selected clients have active open deals.',
          blockedClients: data.blockedClients || [],
        });
      } else {
        showFeedback('error', data?.message || 'Failed to delete some clients');
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleConfirmForceDelete = async () => {
    try {
      setBulkProcessing(true);
      if (forceDeleteModal.isBulk) {
        const res = await salesService.bulkDeleteClients(forceDeleteModal.ids, true);
        setSelectedClients([]);
        showFeedback('success', res?.data?.message || 'Selected clients deleted and linked deals unlinked.');
      } else if (forceDeleteModal.targetId) {
        await salesService.deleteClient(forceDeleteModal.targetId, true);
        setSelectedClients((prev) => prev.filter((item) => item !== forceDeleteModal.targetId));
        showFeedback('success', 'Client deleted and linked deals unlinked.');
      }
      setForceDeleteModal({ open: false, isBulk: false, targetId: null, ids: [], message: '', blockedClients: [] });
      fetchClients(false);
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || 'Failed to delete client(s)');
    } finally {
      setBulkProcessing(false);
    }
  };

  if (initialLoading) return <Loader />;

  return (
    <div className="timesheets-list-page">
      <SalesWorkflowStepper active="clients" />
      {/* Header Row */}
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">Manage Client 360 — payments, pending dues, assets &amp; documents</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => navigate('/sales/clients/new')}>
            <FiPlus /> Add Client
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 16px',
            borderRadius: '10px',
            marginBottom: '16px',
            background: feedback.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${feedback.type === 'success' ? '#86efac' : '#fecaca'}`,
            color: feedback.type === 'success' ? '#047857' : '#b91c1c',
            fontWeight: 600,
            fontSize: '13.5px',
          }}
        >
          {feedback.type === 'error' ? <FiAlertCircle /> : <FiCheckCircle />}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* Server-Backed Stats Cards */}
      <div className="workspace-metrics" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '20px',
      }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
            <FiUsers />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.totalClients}</div>
            <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Total Clients • {formatCurrency(summary.totalRevenue || 0)}</div>
          </div>
        </div>

        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
            <FiCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.activeCount}</div>
            <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Active</div>
          </div>
        </div>

        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
            <FiTarget />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.prospectCount}</div>
            <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Prospects</div>
          </div>
        </div>

        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
            <FiXCircle />
          </div>
          <div>
            <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.inactiveCount}</div>
            <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Inactive</div>
          </div>
        </div>
      </div>

      {/* Unified Filter Bar */}
      <SalesFilterBar
        searchValue={searchQuery}
        onSearchChange={(val) => {
          setPagination((prev) => ({ ...prev, page: 1 }));
          setSearchQuery(val);
        }}
        searchPlaceholder="Search client name, company, phone, email, industry, GSTIN..."
        quickFilters={[
          { id: 'all', label: 'All Clients', count: summary.totalClients, active: !activeFilters.status, onClick: () => applyFilterPatch({ status: '' }) },
          { id: 'active', label: 'Active', tone: 'success', count: summary.activeCount, active: activeFilters.status === 'active', onClick: () => applyFilterPatch({ status: activeFilters.status === 'active' ? '' : 'active' }) },
          { id: 'prospect', label: 'Prospects', tone: 'warning', count: summary.prospectCount, active: activeFilters.status === 'prospect', onClick: () => applyFilterPatch({ status: activeFilters.status === 'prospect' ? '' : 'prospect' }) },
          { id: 'inactive', label: 'Inactive', tone: 'danger', count: summary.inactiveCount, active: activeFilters.status === 'inactive', onClick: () => applyFilterPatch({ status: activeFilters.status === 'inactive' ? '' : 'inactive' }) },
        ]}
        filters={[
          {
            key: 'status',
            label: 'Status',
            value: activeFilters.status,
            onChange: (val) => applyFilterPatch({ status: val }),
            options: [
              { value: '', label: 'All Statuses' },
              { value: 'active', label: 'Active' },
              { value: 'prospect', label: 'Prospect' },
              { value: 'inactive', label: 'Inactive' },
            ],
          },
          {
            key: 'sortBy',
            label: 'Sort By',
            value: activeFilters.sortBy,
            onChange: (val) => applyFilterPatch({ sortBy: val }),
            options: [
              { value: 'newest', label: 'Newest First' },
              { value: 'oldest', label: 'Oldest First' },
              { value: 'name', label: 'Name (A-Z)' },
              { value: 'revenue-high', label: 'Revenue: High to Low' },
            ],
          },
        ]}
        activeChips={[
          ...(debouncedSearch ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: () => { setSearchQuery(''); setDebouncedSearch(''); } }] : []),
          ...(activeFilters.status ? [{ key: 'status', label: 'Status', value: activeFilters.status, onRemove: () => applyFilterPatch({ status: '' }) }] : []),
        ]}
        onClearAll={handleClearFilters}
        totalCount={pagination.total || clients.length}
        resultLabel="clients"
      />

      {selectedClients.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          borderRadius: '10px',
          marginBottom: '16px',
          color: 'white',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{ background: '#3b82f6', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 700 }}>
              {selectedClients.length} Selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedClients([])}
              style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '12px', textDecoration: 'underline', cursor: 'pointer' }}
            >
              Deselect All
            </button>
          </div>
          <button
            className="btn btn-sm"
            onClick={handleBulkDelete}
            disabled={bulkProcessing}
            style={{ background: '#ef4444', color: 'white', border: 'none', fontWeight: 600 }}
          >
            Delete ({selectedClients.length})
          </button>
        </div>
      )}

      <div className="table-container-responsive">
        <ClientTable
          clients={clients}
          selectedClients={selectedClients}
          onSelectClients={setSelectedClients}
          onDelete={handleDelete}
          pagination={pagination}
          onPageChange={(p) => setPagination((prev) => ({ ...prev, page: p }))}
          loading={loading}
        />
      </div>

      <Modal
        isOpen={forceDeleteModal.open}
        onClose={() => setForceDeleteModal({ open: false, isBulk: false, targetId: null, ids: [], message: '', blockedClients: [] })}
        title="Active Deals Detected"
      >
        <p style={{ marginBottom: '12px', color: 'var(--text-main)' }}>{forceDeleteModal.message}</p>
        {forceDeleteModal.blockedClients.length > 0 && (
          <ul style={{ marginBottom: '16px', paddingLeft: '18px', fontSize: '13px' }}>
            {forceDeleteModal.blockedClients.map((bc) => (
              <li key={bc.clientId || bc._id}>
                <strong>{bc.name}</strong> ({bc.activeDealsCount} active deal(s))
              </li>
            ))}
          </ul>
        )}
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '20px' }}>
          Deleting anyway will unlink those deals while deleting the client record.
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            className="btn btn-secondary"
            onClick={() => setForceDeleteModal({ open: false, isBulk: false, targetId: null, ids: [], message: '', blockedClients: [] })}
          >
            Cancel
          </button>
          <button
            className="btn"
            style={{ background: '#dc2626', color: 'white' }}
            disabled={bulkProcessing}
            onClick={handleConfirmForceDelete}
          >
            {bulkProcessing ? 'Deleting...' : 'Force Delete & Unlink'}
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default ClientList;
