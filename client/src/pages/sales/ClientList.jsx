import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiSearch, FiFilter, FiChevronUp, FiChevronDown, FiUsers, FiCheckCircle, FiXCircle, FiTarget } from 'react-icons/fi';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import ClientTable from '../../components/Sales/ClientTable';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import '../../styles/employee/timesheets.css';

const ClientList = () => {
  const navigate = useNavigate();
  const [clients, setClients] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const filterRef = useRef(null);
  const buttonRef = useRef(null);

  // Split state for Search (Instant/Debounced) vs Filters (Manual Apply)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // UI State for inputs
  const [filterInputs, setFilterInputs] = useState({
    status: ''
  });

  // API State for active filters
  const [activeFilters, setActiveFilters] = useState({
    status: ''
  });

  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 0 });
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

  // Debounce Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 500);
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
        ...activeFilters
      };

      // Remove empty filters
      Object.keys(params).forEach(key => {
        if (params[key] === '' || params[key] === null || params[key] === undefined) {
          delete params[key];
        }
      });

      const res = await salesService.getClients(params);
      const normalized = normalizeSalesListResponse(res);
      if (normalized.success) {
        setClients(normalized.data || []);
        setPagination(prev => ({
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

  // Initial load
  useEffect(() => {
    fetchClients(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch when Debounced Search OR Active Filters OR Page change
  useEffect(() => {
    if (!initialLoading) {
      fetchClients(false);
    }
  }, [debouncedSearch, activeFilters, pagination.page, fetchClients, initialLoading]);

  const handleApplyFilters = () => {
    setActiveFilters(filterInputs);
    setPagination({ ...pagination, page: 1 }); // Reset to page 1 when applying filters
  };

  const handleClearFilters = () => {
    const resetState = { status: '' };
    setFilterInputs(resetState);
    setActiveFilters(resetState);
    setSearchQuery('');
    setPagination({ ...pagination, page: 1 });
  };

  const getActiveCount = () => {
    let count = 0;
    if (filterInputs.status) count++;
    return count;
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
      setForceDeleteModal({
        open: false,
        isBulk: false,
        targetId: null,
        ids: [],
        message: '',
        blockedClients: [],
      });
      fetchClients(false);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to delete client(s)';
      showFeedback('error', msg);
    } finally {
      setBulkProcessing(false);
    }
  };

  if (initialLoading) return <Loader />;

  return (
    <div className="timesheets-list-page">
      {/* Header Row */}
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">Manage all clients</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => navigate('/sales/clients/new')}>
            <FiPlus /> Add Client
          </button>
          <button
            ref={buttonRef}
            className="btn filter-btn-mobile"
            onClick={() => setShowFilters(!showFilters)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              minWidth: '100px',
              justifyContent: 'center',
              background: showFilters ? '#eff6ff' : 'white',
              border: showFilters ? '1px solid #3b82f6' : '1px solid #d1d5db',
              color: showFilters ? '#2563eb' : '#374151',
              transition: 'all 0.2s'
            }}
          >
            <FiFilter style={{ color: showFilters ? '#2563eb' : '#6b7280' }} />
            <span style={{ fontWeight: 500 }}>Filters</span>
            {showFilters ? <FiChevronUp /> : <FiChevronDown />}
            {(getActiveCount() > 0) && (
              <span style={{
                background: '#3b82f6',
                color: 'white',
                padding: '1px 6px',
                borderRadius: '10px',
                fontSize: '10px',
                fontWeight: 700
              }}>
                {getActiveCount()}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="workspace-metrics" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {/* Total Clients */}
        <div style={{
          background: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '12px',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '20px'
          }}>
            <FiUsers />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {clients.length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Total Clients
            </div>
          </div>
        </div>

        {/* Active */}
        <div style={{
          background: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '12px',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '20px'
          }}>
            <FiCheckCircle />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {clients.filter(c => c.status === 'active').length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Active
            </div>
          </div>
        </div>

        {/* Inactive */}
        <div style={{
          background: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '12px',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '20px'
          }}>
            <FiXCircle />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {clients.filter(c => c.status === 'inactive').length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Inactive
            </div>
          </div>
        </div>

        {/* Prospects */}
        <div style={{
          background: 'white',
          border: '1px solid #e5e7eb',
          borderRadius: '12px',
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          gap: '16px'
        }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '20px'
          }}>
            <FiTarget />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {clients.filter(c => c.status === 'prospect').length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Prospects
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar Section */}
      <div className="search-bar-section" style={{ marginBottom: '16px' }}>
        <div className="toolbar-search" style={{ margin: 0, width: '100%', maxWidth: '280px' }}>
          <FiSearch className="search-icon" />
          <input
            type="text"
            placeholder="Search clients..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Toolbar Container - Relative for Filter Panel positioning */}
      <div style={{ position: 'relative', zIndex: 50 }}>

        {/* 2. Filter Panel (Absolute Overlay) */}
        {showFilters && (
          <div className="filter-panel-overlay fade-in" ref={filterRef} style={{
            position: 'absolute',
            top: '100%',
            left: '0',
            width: '100%', // Flexible width
            background: '#f9fafb',
            padding: '24px',
            marginTop: '8px',
            border: '1px solid #e5e7eb',
            borderRadius: '12px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            zIndex: 2000,
            display: 'flex',
            flexDirection: 'column',
            gap: '24px'
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '32px', width: '100%', flexWrap: 'wrap' }}>

              {/* Status Filter */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <label style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</label>
                <div style={{ position: 'relative', width: '160px' }}>
                  <select
                    value={filterInputs.status}
                    onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
                    style={{
                      appearance: 'none',
                      width: '100%',
                      background: 'white',
                      border: '1px solid #d1d5db',
                      borderRadius: '6px',
                      padding: '0 32px 0 12px',
                      fontSize: '13px',
                      color: '#374151',
                      height: '38px',
                      cursor: 'pointer',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                      outline: 'none'
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="prospect">Prospect</option>
                  </select>
                  <FiChevronDown style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', pointerEvents: 'none' }} />
                </div>
              </div>

              {/* Actions */}
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '12px', height: '38px' }}>
                <button
                  onClick={handleClearFilters}
                  style={{
                    fontSize: '13px',
                    fontWeight: 500,
                    color: '#6b7280',
                    background: 'transparent',
                    border: '1px solid transparent',
                    cursor: 'pointer',
                    padding: '0 12px',
                    borderRadius: '6px',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    transition: 'color 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = '#111827';
                    e.currentTarget.style.background = '#f3f4f6';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = '#6b7280';
                    e.currentTarget.style.background = 'transparent';
                  }}
                >
                  Clear All
                </button>
                <button
                  onClick={() => { handleApplyFilters(); setShowFilters(false); }}
                  style={{
                    background: '#2563eb', // Primary Blue
                    color: 'white',
                    border: 'none',
                    padding: '0 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    borderRadius: '6px',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.1)',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    cursor: 'pointer'
                  }}
                >
                  Apply
                </button>
              </div>

            </div>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          style={{
            marginTop: '14px',
            marginBottom: '10px',
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: feedback.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${feedback.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            color: feedback.type === 'success' ? '#065f46' : '#991b1b',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          <span>{feedback.message}</span>
          <button
            onClick={() => setFeedback(null)}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Bulk Selection Bar */}
      {selectedClients.length > 0 && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 18px',
          background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
          borderRadius: '10px',
          marginTop: '16px',
          marginBottom: '16px',
          color: 'white',
          boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span style={{
              background: '#3b82f6',
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '12px',
              fontWeight: 700
            }}>
              {selectedClients.length} Selected
            </span>
            <span style={{ fontSize: '13px', color: '#cbd5e1' }}>
              Manage selected client records
            </span>
            <button
              onClick={() => setSelectedClients([])}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#94a3b8',
                fontSize: '12px',
                textDecoration: 'underline',
                cursor: 'pointer'
              }}
            >
              Deselect All
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              className="btn btn-sm"
              onClick={handleBulkDelete}
              disabled={bulkProcessing}
              style={{
                background: '#ef4444',
                color: 'white',
                border: 'none',
                fontWeight: 600,
                fontSize: '13px'
              }}
            >
              Delete ({selectedClients.length})
            </button>
          </div>
        </div>
      )}

      {/* Content */}
      <div>
        {loading && <div style={{ padding: '20px', textAlign: 'center' }}><Loader /></div>}

        <ClientTable
          clients={clients}
          selectedClients={selectedClients}
          onSelectClients={setSelectedClients}
          onDelete={handleDelete}
          pagination={pagination}
          onPageChange={(page) => setPagination({ ...pagination, page })}
        />
      </div>

      {/* Force Delete Modal when Active Deals exist */}
      <Modal
        isOpen={forceDeleteModal.open}
        onClose={() => setForceDeleteModal((prev) => ({ ...prev, open: false }))}
        title="Client Has Active Deals"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <p style={{ margin: 0, color: '#374151', fontSize: '14px', lineHeight: 1.5 }}>
            {forceDeleteModal.message}
          </p>
          {forceDeleteModal.blockedClients?.length > 0 && (
            <ul style={{ margin: '4px 0 0 18px', padding: 0, fontSize: '13px', color: '#4b5563' }}>
              {forceDeleteModal.blockedClients.map((b) => (
                <li key={b._id}>
                  <strong>{b.name}</strong> — {b.activeDealsCount} active deal(s)
                </li>
              ))}
            </ul>
          )}
          <p style={{ margin: 0, color: '#6b7280', fontSize: '13px', lineHeight: 1.45 }}>
            Proceeding will safely unlink the client from associated deals, contacts, proposals, and quotations, then permanently remove the selected client record(s).
          </p>
          <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '12px' }}>
            <button
              className="btn btn-secondary"
              disabled={bulkProcessing}
              onClick={() => setForceDeleteModal((prev) => ({ ...prev, open: false }))}
            >
              Cancel
            </button>
            <button
              className="btn"
              disabled={bulkProcessing}
              style={{ background: '#ef4444', color: 'white', border: 'none' }}
              onClick={handleConfirmForceDelete}
            >
              {bulkProcessing ? 'Deleting...' : 'Unlink Deals & Delete'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default ClientList;
