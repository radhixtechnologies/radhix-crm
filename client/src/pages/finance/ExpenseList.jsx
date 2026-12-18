import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiSearch, FiFilter, FiX, FiChevronDown, FiChevronUp, FiRefreshCw, FiDollarSign, FiCheckCircle, FiClock, FiFileText } from 'react-icons/fi';
import { financeService } from '../../services/financeService';
import ExpenseTable from '../../components/Finance/ExpenseTable';
import BulkActionBar from '../../components/common/BulkActionBar';
import useBulkSelect from '../../hooks/useBulkSelect';
import { runBulkSettled } from '../../utils/bulkActions';
import Loader from '../../components/common/Loader';
import { EXPENSE_CATEGORY_ITEMS } from '../../constants/expenseCategories';
import '../../styles/finance/invoice-form-modern.css';
import '../../styles/finance/expenses-modern.css';

const ExpenseList = () => {
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);

  // Split state for Search (Instant/Debounced) vs Filters (Manual Apply)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // UI State for inputs
  const [filterInputs, setFilterInputs] = useState({
    category: '',
    expenseType: '',
    status: '',
    vendor: '',
    dateFrom: '',
    dateTo: '',
    isRecurring: '',
  });

  const [showFilters, setShowFilters] = useState(false);
  const filterRef = useRef(null);
  const buttonRef = useRef(null);
  const initialFetch = useRef(true);

  // API State for active filters
  const [activeFilters, setActiveFilters] = useState({
    category: '',
    expenseType: '',
    status: '',
    vendor: '',
    dateFrom: '',
    dateTo: '',
    isRecurring: '',
  });

  const [summary, setSummary] = useState({ totalAmount: 0, paidCount: 0, approvedCount: 0, pendingCount: 0 });
  // Debounce Search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPagination((current) => ({ ...current, page: 1 }));
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, pages: 0 });
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const {
    selectedIds,
    setSelectedIds,
    allVisibleSelected,
    someVisibleSelected,
    handleSelectAll,
    toggleSelect,
    clearSelection,
  } = useBulkSelect(expenses);

  const fetchExpenses = useCallback(async (isInitialLoad = false) => {
    try {
      if (isInitialLoad) setInitialLoading(true);
      else setLoading(true);

      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: debouncedSearch,
        ...activeFilters
      };

      const res = await financeService.getExpenses(params);
      if (res.data.success) {
        setExpenses(res.data.data || []);
        setSummary(res.data.summary || { totalAmount: 0, paidCount: 0, approvedCount: 0, pendingCount: 0 });
        setPagination((current) => ({
          ...current,
          total: res.data.total || 0,
          pages: res.data.pages || 0,
          page: res.data.page || current.page,
        }));
      }
    } catch (error) {
      console.error('Error fetching expenses:', error);
    } finally {
      if (isInitialLoad) setInitialLoading(false);
      else setLoading(false);
    }
  }, [activeFilters, debouncedSearch, pagination.limit, pagination.page]);

  useEffect(() => {
    const isInitialLoad = initialFetch.current;
    initialFetch.current = false;
    fetchExpenses(isInitialLoad);
  }, [fetchExpenses]);

  const handleApplyFilters = () => {
    setActiveFilters({ ...filterInputs });
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const handleClearFilters = () => {
    const resetState = {
      category: '',
      expenseType: '',
      status: '',
      vendor: '',
      dateFrom: '',
      dateTo: '',
      isRecurring: '',
    };
    setFilterInputs(resetState);
    setActiveFilters(resetState);
    setSearchQuery('');
    setPagination((current) => ({ ...current, page: 1 }));
  };

  const getActiveCount = () => {
    // Count non-empty values
    let count = 0;
    if (filterInputs.category) count++;
    if (filterInputs.expenseType) count++;
    if (filterInputs.status) count++;
    if (filterInputs.vendor) count++;
    if (filterInputs.dateFrom) count++;
    if (filterInputs.dateTo) count++;
    if (filterInputs.isRecurring) count++;
    return count;
  };

  const handleDelete = async (id) => {
    try {
      await financeService.deleteExpense(id);
      setSelectedIds((prev) => prev.filter((item) => item !== id));
      fetchExpenses(false);
    } catch (error) {
      alert(error?.response?.data?.message || 'Failed to delete expense');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} selected expense(s)?`)) return;
    try {
      setBulkProcessing(true);
      const { succeededIds, failedIds, firstErrorMessage } = await runBulkSettled(
        selectedIds,
        (id) => financeService.deleteExpense(id)
      );
      setSelectedIds(failedIds);
      if (succeededIds.length > 0) fetchExpenses(false);
      if (failedIds.length > 0) {
        alert(firstErrorMessage || `Failed to delete ${failedIds.length} expense(s)`);
      }
    } finally {
      setBulkProcessing(false);
    }
  };

  return (
    <div className="invoice-list-page">
      {/* Header Row */}
      <div className="timesheets-page-header">
        <div className="title-text">
          <h1 className="page-title">Expenses</h1>
          <p className="page-subtitle">Manage and track all company expenses • {pagination.total} total</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-outline" onClick={() => fetchExpenses(false)} disabled={loading}>
            <FiRefreshCw className={loading ? 'spin' : ''} />
            Refresh
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/finance/expenses/new')}>
            <FiPlus /> Add Expense
          </button>
          <button
            ref={buttonRef}
            className="btn btn-outline"
            onClick={() => setShowFilters(!showFilters)}
            style={{
              background: showFilters ? '#eff6ff' : 'white',
              borderColor: showFilters ? '#3b82f6' : 'var(--border)',
              color: showFilters ? '#2563eb' : 'var(--text-primary)',
              minWidth: '110px'
            }}
          >
            <FiFilter /> Filters {showFilters ? <FiChevronUp /> : <FiChevronDown />}
            {(getActiveCount() > 0) && (
              <span style={{
                background: '#3b82f6',
                color: 'white',
                padding: '1px 6px',
                borderRadius: '10px',
                fontSize: '10px',
                fontWeight: 700,
                marginLeft: '4px'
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
        padding: '0 24px',
        marginBottom: '24px'
      }}>
        {/* Total Expenses */}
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
            <FiFileText />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {pagination.total}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Total Expenses
            </div>
          </div>
        </div>

        {/* Total Amount */}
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
            <FiDollarSign />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              ₹{Number(summary.totalAmount || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Total Amount
            </div>
          </div>
        </div>

        {/* Approved */}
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
              {summary.approvedCount + summary.paidCount}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Approved
            </div>
          </div>
        </div>

        {/* Pending */}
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
            background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'white',
            fontSize: '20px'
          }}>
            <FiClock />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {summary.pendingCount}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Pending
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div style={{ position: 'relative', zIndex: 50, padding: '0 24px', marginBottom: '16px' }}>
        {/* Search Bar */}
        <div className="search-bar-section" style={{ marginBottom: '16px' }}>
          <div className="toolbar-search" style={{ margin: 0, width: '100%', maxWidth: '320px' }}>
            <FiSearch className="search-icon" />
            <input
              type="text"
              placeholder="Search expenses..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {showFilters && (
          <div className="filter-panel-overlay fade-in" ref={filterRef}>
            <div className="filter-panel-row">
              <div className="filter-group">
                <label className="filter-group-label">Expense Scope</label>
                <div className="filter-select-wrapper">
                  <select
                    className="filter-input"
                    value={filterInputs.expenseType}
                    onChange={(e) => setFilterInputs({ ...filterInputs, expenseType: e.target.value })}
                  >
                    <option value="">All Scopes</option>
                    <option value="office">Office Costs</option>
                    <option value="operational">Business Operations</option>
                    <option value="deal">Deal Expenses</option>
                  </select>
                  <FiChevronDown className="select-icon" />
                </div>
              </div>

              <div className="filter-group">
                <label className="filter-group-label">Status</label>
                <div className="filter-select-wrapper">
                  <select
                    className="filter-input"
                    value={filterInputs.status}
                    onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
                  >
                    <option value="">All Statuses</option>
                    <option value="paid">Paid</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <FiChevronDown className="select-icon" />
                </div>
              </div>

              <div className="filter-group">
                <label className="filter-group-label">Recurring</label>
                <div className="filter-select-wrapper">
                  <select
                    className="filter-input"
                    value={filterInputs.isRecurring}
                    onChange={(e) => setFilterInputs({ ...filterInputs, isRecurring: e.target.value })}
                  >
                    <option value="">All Expenses</option>
                    <option value="true">Recurring Templates</option>
                    <option value="false">One-time Expenses</option>
                  </select>
                  <FiChevronDown className="select-icon" />
                </div>
              </div>

              <div className="filter-group">
                <label className="filter-group-label">Category</label>
                <div className="filter-select-wrapper">
                  <select
                    className="filter-input"
                    value={filterInputs.category}
                    onChange={(e) => setFilterInputs({ ...filterInputs, category: e.target.value })}
                  >
                    <option value="">All Categories</option>
                    {EXPENSE_CATEGORY_ITEMS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                  <FiChevronDown className="select-icon" />
                </div>
              </div>

              <div className="filter-group">
                <label className="filter-group-label">Vendor</label>
                <input
                  type="text"
                  className="filter-input"
                  placeholder="Vendor Name"
                  value={filterInputs.vendor}
                  onChange={(e) => setFilterInputs({ ...filterInputs, vendor: e.target.value })}
                />
              </div>

              <div className="filter-group">
                <label className="filter-group-label">Date Range</label>
                <div className="filter-date-inputs">
                  <input
                    type="date"
                    className="filter-input date-input"
                    value={filterInputs.dateFrom}
                    onChange={(e) => setFilterInputs({ ...filterInputs, dateFrom: e.target.value })}
                  />
                  <span className="date-separator">→</span>
                  <input
                    type="date"
                    className="filter-input date-input"
                    value={filterInputs.dateTo}
                    onChange={(e) => setFilterInputs({ ...filterInputs, dateTo: e.target.value })}
                  />
                </div>
              </div>

              <div className="filter-panel-actions">
                <button className="btn btn-text" onClick={handleClearFilters}>
                  Clear All
                </button>
                <button className="btn btn-primary" onClick={() => { handleApplyFilters(); setShowFilters(false); }}>
                  Apply Filters
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Content */}
      <BulkActionBar
        selectedCount={selectedIds.length}
        label="Manage selected expense records"
        onClear={clearSelection}
      >
        <button
          className="btn btn-sm"
          onClick={handleBulkDelete}
          disabled={bulkProcessing}
          style={{ background: '#ef4444', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
        >
          {bulkProcessing ? 'Deleting...' : `Delete (${selectedIds.length})`}
        </button>
      </BulkActionBar>
      {initialLoading ? <Loader /> : (
        <div className="table-container-responsive">
          <ExpenseTable
            expenses={expenses}
            onDelete={handleDelete}
            pagination={pagination}
            onPageChange={(p) => setPagination({ ...pagination, page: p })}
            onLimitChange={(limit) => setPagination((current) => ({ ...current, limit, page: 1 }))}
            loading={loading}
            selectedIds={selectedIds}
            allVisibleSelected={allVisibleSelected}
            someVisibleSelected={someVisibleSelected}
            onSelectAll={handleSelectAll}
            onToggleSelect={toggleSelect}
          />
        </div>
      )}
    </div>
  );
};

export default ExpenseList;
