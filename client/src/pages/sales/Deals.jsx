import SavedFilters from '../../components/common/SavedFilters';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiTarget, FiCheckCircle, FiXCircle, FiTrendingUp } from 'react-icons/fi';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import DealTable from '../../components/Sales/DealTable';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import Loader from '../../components/common/Loader';
import { toast } from '../../utils/toast';
import { formatCurrency } from '../../utils/format';
import '../../styles/employee/timesheets.css';

const Deals = () => {
    const navigate = useNavigate();
    const [deals, setDeals] = useState([]);
    const [initialLoading, setInitialLoading] = useState(true);
    const [loading, setLoading] = useState(false);
    const [summary, setSummary] = useState({ total: 0, inProgress: 0, won: 0, lost: 0, totalValue: 0 });

    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    const [activeFilters, setActiveFilters] = useState({
        sortBy: 'newest',
        stage: '',
        owner: ''
    });

    const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
    const [selectedDeals, setSelectedDeals] = useState([]);
    const [bulkProcessing, setBulkProcessing] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 350);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    const requestId = useRef(0);
    const fetchDeals = useCallback(async (isInitialLoad = false) => {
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

            const res = await salesService.getDeals(params);
            if (id !== requestId.current) return;
            const normalized = normalizeSalesListResponse(res);
            if (normalized.success) {
                const rows = normalized.data || [];
                setDeals(rows);
                if (normalized.summary) {
                    setSummary({
                        total: normalized.summary.totalDeals ?? normalized.summary.total ?? normalized.total,
                        inProgress: normalized.summary.openCount ?? normalized.summary.inProgress ?? normalized.summary.open ?? rows.filter((d) => !['closed-won', 'closed-lost'].includes(d.stage)).length,
                        won: normalized.summary.wonCount ?? normalized.summary.won ?? normalized.summary.closedWon ?? rows.filter((d) => d.stage === 'closed-won').length,
                        lost: normalized.summary.lostCount ?? normalized.summary.lost ?? normalized.summary.closedLost ?? rows.filter((d) => d.stage === 'closed-lost').length,
                        totalValue: normalized.summary.totalValue ?? rows.reduce((s, d) => s + (Number(d.value) || 0), 0),
                    });
                } else {
                    setSummary({
                        total: normalized.total,
                        inProgress: rows.filter((d) => !['closed-won', 'closed-lost'].includes(d.stage)).length,
                        won: rows.filter((d) => d.stage === 'closed-won').length,
                        lost: rows.filter((d) => d.stage === 'closed-lost').length,
                        totalValue: rows.reduce((s, d) => s + (Number(d.value) || 0), 0),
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
            if (id !== requestId.current) return;
            console.error('Error fetching deals:', error);
            toast.error(error?.response?.data?.message || 'Failed to load deals.');
        } finally {
            if (id === requestId.current) {
                setInitialLoading(false);
                setLoading(false);
            }
        }
    }, [debouncedSearch, activeFilters, pagination.page, pagination.limit]);

    useEffect(() => {
        fetchDeals(requestId.current === 0);
        return () => { requestId.current += 1; };
    }, [fetchDeals]);

    const applyFilterPatch = (patch) => {
        setActiveFilters((prev) => ({ ...prev, ...patch }));
        setPagination((prev) => ({ ...prev, page: 1 }));
        setSelectedDeals([]);
    };

    const handleClearFilters = () => {
        setPagination(prev => ({ ...prev, page: 1 }));
        setActiveFilters({ sortBy: 'newest', stage: '', owner: '' });
        setSearchQuery('');
        setDebouncedSearch('');
        setSelectedDeals([]);
    };

    const handleDelete = async (id) => {
        try {
            await salesService.deleteDeal(id);
            setSelectedDeals(prev => prev.filter(item => item !== id));
            toast.success('Deal deleted.');
            fetchDeals(false);
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Failed to delete deal');
        }
    };

    const handleBulkDelete = async () => {
        if (selectedDeals.length === 0) return;
        if (!window.confirm(`Are you sure you want to delete ${selectedDeals.length} selected deal(s)?`)) return;
        try {
            setBulkProcessing(true);
            const results = await Promise.allSettled(selectedDeals.map(id => salesService.deleteDeal(id)));
            const failedIds = [];
            let firstError = '';
            results.forEach((r, idx) => {
                if (r.status === 'rejected') {
                    failedIds.push(selectedDeals[idx]);
                    if (!firstError) {
                        firstError = r.reason?.response?.data?.message || r.reason?.message || '';
                    }
                }
            });
            setSelectedDeals(failedIds);
            if (failedIds.length < selectedDeals.length) {
                fetchDeals(false);
            }
            if (failedIds.length > 0) {
                toast.error(firstError || `Failed to delete ${failedIds.length} deal(s)`);
            } else {
                toast.success('Selected deals deleted.');
            }
        } catch (err) {
            console.error('Error deleting deals:', err);
            toast.error(err?.response?.data?.message || 'Failed to delete some deals');
        } finally {
            setBulkProcessing(false);
        }
    };

    return (
        <div className="timesheets-list-page">
            <SalesWorkflowStepper active="deals" />
            {/* Header Row */}
            <div className="timesheets-page-header">
                <div className="header-title-group">
                    <div className="title-text">
                        <h1 className="page-title">Deals</h1>
                        <p className="page-subtitle">Converted leads move here — mark Won to automatically promote/create an active Client</p>
                    </div>
                </div>
                <div className="header-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button className="btn btn-outline" onClick={() => navigate('/sales/pipeline')}>
                        Pipeline Board
                    </button>
                    <button className="btn btn-primary" onClick={() => navigate('/sales/leads')}>
                        <FiPlus /> Convert from Leads
                    </button>
                </div>
            </div>

            <SavedFilters
                screen="deals"
                filters={activeFilters}
                onApply={next => {
                    setActiveFilters(next);
                    setSearchQuery('');
                    setDebouncedSearch('');
                    setPagination(prev => ({ ...prev, page: 1 }));
                    setSelectedDeals([]);
                }}
            />

            {/* Server-Backed Stats Cards */}
            <div className="workspace-metrics" style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '16px',
                marginBottom: '20px'
            }}>
                <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
                        <FiTarget />
                    </div>
                    <div>
                        <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.total}</div>
                        <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Total Deals • {formatCurrency(summary.totalValue || 0)}</div>
                    </div>
                </div>

                <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
                        <FiTrendingUp />
                    </div>
                    <div>
                        <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.inProgress}</div>
                        <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>In Progress</div>
                    </div>
                </div>

                <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
                        <FiCheckCircle />
                    </div>
                    <div>
                        <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.won}</div>
                        <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Won (Clients)</div>
                    </div>
                </div>

                <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px', display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ width: '46px', height: '46px', borderRadius: '12px', background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: '20px' }}>
                        <FiXCircle />
                    </div>
                    <div>
                        <div style={{ fontSize: '22px', fontWeight: '700', color: '#111827' }}>{summary.lost}</div>
                        <div style={{ fontSize: '12.5px', color: '#6b7280', fontWeight: '500' }}>Lost</div>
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
                searchPlaceholder="Search deal title, contact, company, phone, email..."
                quickFilters={[
                    { id: 'all', label: 'All Deals', count: summary.total, active: !activeFilters.stage, onClick: () => applyFilterPatch({ stage: '' }) },
                    { id: 'new-deal', label: 'New Deal', active: activeFilters.stage === 'new-deal', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'new-deal' ? '' : 'new-deal' }) },
                    { id: 'proposal', label: 'Proposal', active: activeFilters.stage === 'proposal', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'proposal' ? '' : 'proposal' }) },
                    { id: 'quotation', label: 'Quotation', active: activeFilters.stage === 'quotation', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'quotation' ? '' : 'quotation' }) },
                    { id: 'negotiation', label: 'Negotiation', tone: 'warning', active: activeFilters.stage === 'negotiation', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'negotiation' ? '' : 'negotiation' }) },
                    { id: 'closed-won', label: 'Won', tone: 'success', count: summary.won, active: activeFilters.stage === 'closed-won', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'closed-won' ? '' : 'closed-won' }) },
                    { id: 'closed-lost', label: 'Lost', tone: 'danger', count: summary.lost, active: activeFilters.stage === 'closed-lost', onClick: () => applyFilterPatch({ stage: activeFilters.stage === 'closed-lost' ? '' : 'closed-lost' }) },
                ]}
                filters={[
                    {
                        key: 'stage',
                        label: 'Stage',
                        value: activeFilters.stage,
                        onChange: (val) => applyFilterPatch({ stage: val }),
                        options: [
                            { value: '', label: 'All Stages' },
                            { value: 'new-deal', label: 'New Deal' },
                            { value: 'proposal', label: 'Proposal' },
                            { value: 'quotation', label: 'Quotation' },
                            { value: 'negotiation', label: 'Negotiation' },
                            { value: 'closed-won', label: 'Closed Won' },
                            { value: 'closed-lost', label: 'Closed Lost' },
                        ],
                    },
                    {
                        key: 'owner',
                        label: 'Owner Scope',
                        value: activeFilters.owner,
                        onChange: (val) => applyFilterPatch({ owner: val }),
                        options: [
                            { value: '', label: 'All Owners' },
                            { value: 'me', label: 'My Deals' },
                            { value: 'unassigned', label: 'Unassigned' },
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
                            { value: 'value-high', label: 'Value: High to Low' },
                            { value: 'value-low', label: 'Value: Low to High' },
                        ],
                    },
                ]}
                activeChips={[
                    ...(debouncedSearch ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: () => { setSearchQuery(''); setDebouncedSearch(''); } }] : []),
                    ...(activeFilters.stage ? [{ key: 'stage', label: 'Stage', value: activeFilters.stage, onRemove: () => applyFilterPatch({ stage: '' }) }] : []),
                    ...(activeFilters.owner ? [{ key: 'owner', label: 'Owner', value: activeFilters.owner, onRemove: () => applyFilterPatch({ owner: '' }) }] : []),
                ]}
                onClearAll={handleClearFilters}
                totalCount={pagination.total || deals.length}
                resultLabel="deals"
            />

            {/* Content */}
            <div>
                {selectedDeals.length > 0 && (
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 18px',
                        background: 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
                        borderRadius: '10px',
                        marginBottom: '16px',
                        color: 'white',
                        boxShadow: '0 4px 12px rgba(15, 23, 42, 0.15)',
                        flexWrap: 'wrap',
                        gap: '12px'
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <span style={{ background: '#3b82f6', padding: '4px 10px', borderRadius: '6px', fontSize: '12px', fontWeight: 700 }}>
                                {selectedDeals.length} Selected
                            </span>
                            <span style={{ fontSize: '13px', color: '#cbd5e1' }}>Manage selected deals</span>
                            <button
                                onClick={() => setSelectedDeals([])}
                                style={{ background: 'transparent', border: 'none', color: '#94a3b8', fontSize: '12px', textDecoration: 'underline', cursor: 'pointer' }}
                            >
                                Deselect All
                            </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <button
                                className="btn btn-sm"
                                onClick={handleBulkDelete}
                                disabled={bulkProcessing}
                                style={{ background: '#ef4444', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
                            >
                                Delete ({selectedDeals.length})
                            </button>
                        </div>
                    </div>
                )}

                {initialLoading ? <Loader /> : (
                    <div className="table-container-responsive">
                        <DealTable
                            deals={deals}
                            selectedDeals={selectedDeals}
                            onSelectDeals={setSelectedDeals}
                            onDelete={handleDelete}
                            pagination={pagination}
                            onPageChange={(p) => setPagination({ ...pagination, page: p })}
                            loading={loading}
                        />
                    </div>
                )}
            </div>
        </div>
    );
};

export default Deals;
