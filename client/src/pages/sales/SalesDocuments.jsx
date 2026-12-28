import { useRef, useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FiPlus, FiFileText, FiClipboard, FiCheckCircle, FiClock } from 'react-icons/fi';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import ProposalTable from '../../components/Sales/ProposalTable';
import QuotationTable from '../../components/Sales/QuotationTable';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import BulkActionBar from '../../components/common/BulkActionBar';
import useBulkSelect from '../../hooks/useBulkSelect';
import { runBulkSettled } from '../../utils/bulkActions';
import Loader from '../../components/common/Loader';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const SalesDocuments = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const tabParam = searchParams.get('tab');
    const [activeTab, setActiveTab] = useState(tabParam === 'quotations' ? 'quotations' : 'proposals'); // 'proposals' or 'quotations'

    useEffect(() => {
        if (tabParam === 'quotations' || tabParam === 'proposals') {
            setActiveTab(tabParam);
        }
    }, [tabParam]);

    // Data State
    const [documents, setDocuments] = useState([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [, setLoading] = useState(false);

    // Filter State
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [activeFilters, setActiveFilters] = useState({ status: '' });
    const [docSummary, setDocSummary] = useState({ total: 0, draft: 0, sent: 0, accepted: 0 });
    const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, pages: 0 });
    const [bulkProcessing, setBulkProcessing] = useState(false);

    const {
        selectedIds,
        setSelectedIds,
        allVisibleSelected,
        someVisibleSelected,
        handleSelectAll,
        toggleSelect,
        clearSelection,
    } = useBulkSelect(documents);

    // Debounce Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const requestId = useRef(0);
    // Fetch Data
    const fetchDocuments = useCallback(async (isInitialLoad = false) => {
        const id = ++requestId.current;
        try {
            if (isInitialLoad) setInitialLoading(true);
            else setLoading(true);

            const params = {
                page: pagination.page,
                limit: pagination.limit,
                search: debouncedSearch,
                ...activeFilters
            };

            // Clean params
            Object.keys(params).forEach(key => {
                if (params[key] === '' || params[key] === null || params[key] === undefined) {
                    delete params[key];
                }
            });

            let res;
            if (activeTab === 'proposals') {
                res = await salesService.getProposals(params);
            } else {
                res = await salesService.getQuotations(params);
            }

            if (id !== requestId.current) return;
            const normalized = normalizeSalesListResponse(res);
            if (normalized.success) {
                const rows = normalized.data || [];
                setDocuments(rows);
                if (normalized.summary) {
                    setDocSummary({
                        total: normalized.summary.total ?? normalized.total,
                        draft: normalized.summary.draft ?? rows.filter((d) => d.status === 'draft').length,
                        sent: normalized.summary.sent ?? rows.filter((d) => d.status === 'sent').length,
                        accepted: normalized.summary.accepted ?? rows.filter((d) => d.status === 'accepted').length,
                    });
                } else {
                    setDocSummary({
                        total: normalized.total,
                        draft: rows.filter((d) => d.status === 'draft').length,
                        sent: rows.filter((d) => d.status === 'sent').length,
                        accepted: rows.filter((d) => d.status === 'accepted').length,
                    });
                }
                setPagination(prev => ({
                    ...prev,
                    page: normalized.page,
                    limit: normalized.limit,
                    total: normalized.total,
                    pages: normalized.pages,
                }));
            }
        } catch (error) {
            console.error(`Error fetching ${activeTab}:`, error);
            // Fallback for demo if API fails
            setDocuments([]);
        } finally {
            if (id === requestId.current) {
                setInitialLoading(false);
                setLoading(false);
            }
        }
    }, [activeTab, debouncedSearch, activeFilters, pagination.page, pagination.limit]);

    const changeTab = (tab) => {
        if (tab === activeTab) return;
        setActiveTab(tab);
        setDocuments([]);
        setInitialLoading(true);
        clearSelection();
        setPagination(prev => ({ ...prev, page: 1 }));
        setSearchQuery('');
        setDebouncedSearch('');
        setActiveFilters({ status: '' });

    };

    useEffect(() => {
        fetchDocuments(requestId.current === 0);
        return () => { requestId.current += 1; };
    }, [fetchDocuments]);

    const applyStatusFilter = (status) => {
        setActiveFilters({ status });
        setPagination((p) => ({ ...p, page: 1 }));
    };

    const deleteSingleDoc = async (id) => {
        const label = activeTab === 'proposals' ? 'proposal' : 'quotation';
        if (!window.confirm(`Are you sure you want to delete this ${label}?`)) return;
        try {
            if (activeTab === 'proposals') await salesService.deleteProposal(id);
            else await salesService.deleteQuotation(id);
            setSelectedIds(prev => prev.filter(item => item !== id));
            toast.success(`${activeTab === 'proposals' ? 'Proposal' : 'Quotation'} deleted.`);
            fetchDocuments(false);
        } catch (err) {
            toast.error(err?.response?.data?.message || `Failed to delete ${label}`);
        }
    };

    const handleBulkDelete = async () => {
        if (selectedIds.length === 0) return;
        const label = activeTab === 'proposals' ? 'proposal(s)' : 'quotation(s)';
        if (!window.confirm(`Are you sure you want to delete ${selectedIds.length} selected ${label}?`)) return;
        try {
            setBulkProcessing(true);
            const { succeededIds, failedIds, firstErrorMessage } = await runBulkSettled(
                selectedIds,
                (id) => activeTab === 'proposals' ? salesService.deleteProposal(id) : salesService.deleteQuotation(id)
            );
            setSelectedIds(failedIds);
            if (succeededIds.length > 0) {
                toast.success(`Deleted ${succeededIds.length} ${label}.`);
                fetchDocuments(false);
            }
            if (failedIds.length > 0) {
                toast.error(firstErrorMessage || `Failed to delete ${failedIds.length} ${label}`);
            }
        } finally {
            setBulkProcessing(false);
        }
    };

    return (
        <div className="timesheets-list-page">
            {/* Header */}
            <div className="timesheets-page-header">
                <div className="header-title-group">
                    <h1 className="page-title">Sales Documents</h1>
                    <p className="page-subtitle">Manage proposals and client quotations</p>
                </div>
                <div className="header-actions">
                    <button
                        className="btn btn-primary"
                        onClick={() => navigate(activeTab === 'proposals' ? '/sales/proposals/new' : '/sales/quotations/new')}
                    >
                        <FiPlus /> Create {activeTab === 'proposals' ? 'Proposal' : 'Quotation'}
                    </button>
                </div>
            </div>

            {/* Unified Filter Bar */}
            <SalesFilterBar
                searchValue={searchQuery}
                onSearchChange={(val) => {
                    setPagination((p) => ({ ...p, page: 1 }));
                    setSearchQuery(val);
                }}
                searchPlaceholder={activeTab === 'quotations' ? 'Search quotation #, title, client or company...' : 'Search proposals...'}
                quickFilters={[
                    { id: 'all', label: 'All', count: docSummary.total, active: !activeFilters.status, onClick: () => applyStatusFilter('') },
                    { id: 'draft', label: 'Draft', count: docSummary.draft, active: activeFilters.status === 'draft', onClick: () => applyStatusFilter(activeFilters.status === 'draft' ? '' : 'draft') },
                    { id: 'sent', label: 'Sent', tone: 'warning', count: docSummary.sent, active: activeFilters.status === 'sent', onClick: () => applyStatusFilter(activeFilters.status === 'sent' ? '' : 'sent') },
                    { id: 'accepted', label: 'Accepted', tone: 'success', count: docSummary.accepted, active: activeFilters.status === 'accepted', onClick: () => applyStatusFilter(activeFilters.status === 'accepted' ? '' : 'accepted') },
                    { id: 'rejected', label: 'Rejected', tone: 'danger', active: activeFilters.status === 'rejected', onClick: () => applyStatusFilter(activeFilters.status === 'rejected' ? '' : 'rejected') },
                    { id: 'expired', label: 'Expired', tone: 'danger', active: activeFilters.status === 'expired', onClick: () => applyStatusFilter(activeFilters.status === 'expired' ? '' : 'expired') },
                ]}
                filters={[
                    {
                        key: 'status',
                        label: 'Status',
                        value: activeFilters.status,
                        onChange: (val) => applyStatusFilter(val),
                        options: [
                            { value: '', label: 'All Statuses' },
                            { value: 'draft', label: 'Draft' },
                            { value: 'sent', label: 'Sent' },
                            { value: 'accepted', label: 'Accepted' },
                            { value: 'rejected', label: 'Rejected' },
                            { value: 'expired', label: 'Expired' },
                        ],
                    },
                ]}
                activeChips={[
                    ...(debouncedSearch ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: () => { setSearchQuery(''); setDebouncedSearch(''); } }] : []),
                    ...(activeFilters.status ? [{ key: 'status', label: 'Status', value: activeFilters.status, onRemove: () => applyStatusFilter('') }] : []),
                ]}
                onClearAll={() => {
                    setSearchQuery('');
                    setDebouncedSearch('');
                    applyStatusFilter('');
                }}
                totalCount={pagination.total || documents.length}
                resultLabel={activeTab}
            />

            {/* Stats Cards */}
            <div className="workspace-metrics" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '16px',
                marginBottom: '24px'
            }}>
                {/* Total Documents */}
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
                            {docSummary.total}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            {activeTab === 'proposals' ? 'Total Proposals' : 'Total Quotations'}
                        </div>
                    </div>
                </div>

                {/* Draft */}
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
                            {docSummary.draft}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Draft
                        </div>
                    </div>
                </div>

                {/* Sent */}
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
                        <FiClipboard />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {docSummary.sent}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Sent
                        </div>
                    </div>
                </div>

                {/* Accepted */}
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
                            {docSummary.accepted}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Accepted
                        </div>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div>
                {/* Tabs */}
                <div style={{ padding: '0 0 20px 0', borderBottom: '1px solid #e5e7eb', marginBottom: '24px' }}>
                    <div style={{ display: 'flex', gap: '32px' }}>
                        <button
                            onClick={() => changeTab('proposals')}
                            style={{
                                padding: '0 0 12px 0',
                                background: 'transparent',
                                border: 'none',
                                borderBottom: activeTab === 'proposals' ? '2px solid #2563eb' : '2px solid transparent',
                                fontWeight: activeTab === 'proposals' ? 600 : 500,
                                color: activeTab === 'proposals' ? '#2563eb' : '#6b7280',
                                display: 'flex', alignItems: 'center', gap: '8px',
                                cursor: 'pointer',
                                fontSize: '14px'
                            }}
                        >
                            <FiFileText /> Proposals
                        </button>
                        <button
                            onClick={() => changeTab('quotations')}
                            style={{
                                padding: '0 0 12px 0',
                                background: 'transparent',
                                border: 'none',
                                borderBottom: activeTab === 'quotations' ? '2px solid #2563eb' : '2px solid transparent',
                                fontWeight: activeTab === 'quotations' ? 600 : 500,
                                color: activeTab === 'quotations' ? '#2563eb' : '#6b7280',
                                display: 'flex', alignItems: 'center', gap: '8px',
                                cursor: 'pointer',
                                fontSize: '14px'
                            }}
                        >
                            <FiClipboard /> Quotations
                        </button>
                    </div>
                </div>
                <BulkActionBar
                    selectedCount={selectedIds.length}
                    label={`Manage selected ${activeTab}`}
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
                {initialLoading ? (
                    <div style={{ padding: '40px', textAlign: 'center' }}><Loader /></div>
                ) : (
                    activeTab === 'proposals' ? (
                        <ProposalTable
                            proposals={documents}
                            pagination={pagination}
                            onPageChange={(p) => setPagination({ ...pagination, page: p })}
                            onDelete={deleteSingleDoc}
                            selectedIds={selectedIds}
                            allVisibleSelected={allVisibleSelected}
                            someVisibleSelected={someVisibleSelected}
                            onSelectAll={handleSelectAll}
                            onToggleSelect={toggleSelect}
                        />
                    ) : (
                        <QuotationTable
                            quotations={documents}
                            pagination={pagination}
                            onPageChange={(p) => setPagination({ ...pagination, page: p })}
                            onDelete={deleteSingleDoc}
                            onRefresh={() => fetchDocuments(false)}
                            selectedIds={selectedIds}
                            allVisibleSelected={allVisibleSelected}
                            someVisibleSelected={someVisibleSelected}
                            onSelectAll={handleSelectAll}
                            onToggleSelect={toggleSelect}
                        />
                    )
                )}
            </div>
        </div>
    );
};

export default SalesDocuments;
