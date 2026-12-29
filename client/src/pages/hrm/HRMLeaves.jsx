import { useCallback, useState, useEffect, useRef } from 'react';
import { employeeService } from '../../services/employeeService';
import { FiCheck, FiX, FiSearch, FiFileText, FiFilter, FiChevronDown, FiChevronUp, FiDownload, FiUser } from 'react-icons/fi';
import Modal from '../../components/common/Modal';
import BulkActionBar from '../../components/common/BulkActionBar';
import { SelectAllCheckbox, RowCheckbox } from '../../components/common/SelectionCheckbox';
import useBulkSelect from '../../hooks/useBulkSelect';
import { runBulkSettled } from '../../utils/bulkActions';
import Loader from '../../components/common/Loader';
import { formatDate } from '../../utils/format';
import 'dayjs';
import HrmWorkflowStepper from '../../components/hrm/HrmWorkflowStepper';
import PaginationBar from '../../components/common/PaginationBar';
import useClientPagination from '../../hooks/useClientPagination';
import '../../styles/employee/leaves.css';

const HRMLeaves = () => {

    const [leaves, setLeaves] = useState([]);
    const leavesPager = useClientPagination(leaves, 10);
    const [initialLoading, setInitialLoading] = useState(true);
    const [loading, setLoading] = useState(false);
    const [showApprovalModal, setShowApprovalModal] = useState(false);
    const [selectedLeave, setSelectedLeave] = useState(null);
    const [approvalComments, setApprovalComments] = useState('');
    const request = useRef(0);
    const [notice, setNotice] = useState('');
    const [decisionError, setDecisionError] = useState('');
    const [processing, setProcessing] = useState(false);
    const [bulkProcessing, setBulkProcessing] = useState(false);

    const {
        selectedIds,
        setSelectedIds,
        allVisibleSelected,
        someVisibleSelected,
        handleSelectAll,
        toggleSelect,
        clearSelection,
    } = useBulkSelect(leaves.filter(leave => leave.status === 'pending'));

    // Split state for Search (Instant/Debounced) vs Filters (Manual Apply)
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');

    // UI State for inputs
    const [filterInputs, setFilterInputs] = useState({
        status: '',
        department: '',
        dateFrom: '',
        dateTo: ''
    });

    // API State for active filters
    const [activeFilters, setActiveFilters] = useState({
        status: '',
        department: '',
        dateFrom: '',
        dateTo: ''
    });

    const [showFilters, setShowFilters] = useState(false);
    const filterRef = useRef(null);
    const buttonRef = useRef(null);

    // Debounce Search
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchQuery);
        }, 500);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    // Initial load


    const fetchLeaves = useCallback(async (isInitialLoad = false) => {
        const id = ++request.current;
        try {
            if (isInitialLoad) setInitialLoading(true);
            else setLoading(true);

            const params = {
                search: debouncedSearch,
                ...activeFilters
            };

            // Map dateFrom/dateTo to startDate/endDate for API
            if (activeFilters.dateFrom) params.startDate = activeFilters.dateFrom;
            if (activeFilters.dateTo) params.endDate = activeFilters.dateTo;

            const response = await employeeService.getLeaves(params);
            if (id !== request.current) return;
            if (!response.data.success) throw new Error('Could not load leave requests');
            const rows = response.data.data || [];
            setLeaves(rows);
            setSelectedIds(previous => previous.filter(key => rows.some(row => row._id === key && row.status === 'pending')));
        } catch {
            if (id !== request.current) return;
            setLeaves([]);
            setSelectedIds([]);
            setNotice('Could not load leave requests. Please refresh.');
        } finally {
            if (id === request.current) { setInitialLoading(false); setLoading(false); }
        }
    }, [activeFilters, debouncedSearch, setSelectedIds]);

    useEffect(() => {
        setSelectedIds([]);
        setNotice('');
        fetchLeaves(true);
        return () => { request.current += 1; };
    }, [fetchLeaves, setSelectedIds]);

    const handleApplyFilters = () => {
        if (filterInputs.dateFrom && filterInputs.dateTo && filterInputs.dateFrom > filterInputs.dateTo) {
            setNotice('Start date must be on or before the end date.');
            return;
        }
        setActiveFilters(filterInputs);
    };

    const handleClearFilters = () => {
        const resetState = { status: '', department: '', dateFrom: '', dateTo: '' };
        setFilterInputs(resetState);
        setActiveFilters(resetState);
        setSearchQuery('');
    };

    const getActiveCount = () => {
        let count = 0;
        if (filterInputs.status) count++;
        if (filterInputs.department) count++;
        if (filterInputs.dateFrom) count++;
        return count;
    };

    const handleApproveReject = async (status) => {
        if (!selectedLeave || processing || bulkProcessing) return;
        try {
            const reason = approvalComments.trim();
            if (status === 'rejected' && !reason) {
                setDecisionError('Add a reason before rejecting this request.');
                return;
            }
            setProcessing(true);
            setDecisionError('');
            await employeeService.updateLeave(selectedLeave._id, {
                status,
                comments: reason,
                ...(status === 'rejected' ? { rejectionReason: reason } : {}),
            });
            setShowApprovalModal(false);
            setSelectedLeave(null);
            setApprovalComments('');
            setNotice('Leave request ' + status + '.');
            await fetchLeaves();
        } catch (error) {
            setDecisionError(error.response?.data?.message || 'Could not update the leave request.');
        } finally {
            setProcessing(false);
        }
    };

    const handleBulkLeaveAction = async (status) => {
        if (selectedIds.length === 0) return;
        let bulkReason = '';
        if (status === 'rejected') {
            const entered = window.prompt(`Enter rejection reason for ${selectedIds.length} selected leave request(s):`);
            if (!entered || !entered.trim()) return;
            bulkReason = entered.trim();
        } else {
            if (!window.confirm(`Approve ${selectedIds.length} selected leave request(s)?`)) return;
        }
        try {
            setBulkProcessing(true);
            const { succeededIds, failedIds, firstErrorMessage } = await runBulkSettled(
                selectedIds,
                (id) => employeeService.updateLeave(id, {
                    status,
                    comments: bulkReason,
                    ...(status === 'rejected' ? { rejectionReason: bulkReason } : {}),
                })
            );
            setSelectedIds(failedIds);
            if (succeededIds.length > 0) {
                setNotice(succeededIds.length + ' leave requests ' + status + '.');
                await fetchLeaves(false);
            }
            if (failedIds.length > 0) {
                alert(firstErrorMessage || `Failed to ${status} ${failedIds.length} leave request(s)`);
            }
        } finally {
            setBulkProcessing(false);
        }
    };

    const handleExportLeaves = () => {
        const header = ['Employee ID', 'Employee Name', 'Department', 'Type', 'Start Date', 'End Date', 'Days', 'Status', 'Reason'];
        const rows = leaves.map((l) => [
            l.employee?.employeeId || '',
            l.employee?.user?.name || '',
            l.employee?.department || '',
            l.type || '',
            l.startDate ? new Date(l.startDate).toISOString().slice(0, 10) : '',
            l.endDate ? new Date(l.endDate).toISOString().slice(0, 10) : '',
            l.days || 0,
            l.status || '',
            String(l.reason || '').replace(/"/g, '""'),
        ]);
        const csv = [header, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `hrm-leaves-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
    };

    return (
        <div className="leaves-list-page">
            <HrmWorkflowStepper active="leaves" />
            {notice && <p className="hr-feedback" role="status">{notice}</p>}
            <div className="leaves-page-header">
                <div className="header-title-group">
                    <h1 className="page-title">Leave Management</h1>
                    <p className="page-subtitle">Manage employee leave requests and approvals</p>
                </div>
                <div className="header-actions">
                    <button className="btn btn-outline" onClick={handleExportLeaves}>
                        <FiDownload /> Export
                    </button>
                    {/* Filters Toggle */}
                    <button
                        ref={buttonRef}
                        className="btn"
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
                {/* Total Requests */}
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
                            {leaves.length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Total Requests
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
                        <FiFileText />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {leaves.filter(l => l.status === 'pending').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Pending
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
                        <FiCheck />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {leaves.filter(l => l.status === 'approved').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Approved
                        </div>
                    </div>
                </div>

                {/* Rejected */}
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
                        <FiX />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {leaves.filter(l => l.status === 'rejected').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Rejected
                        </div>
                    </div>
                </div>
            </div>

            {/* Visual Divider */}
            <div style={{ height: '1px', background: '#e5e7eb', margin: '0 0 16px 0' }}></div>

            {/* Toolbar Container - Relative for Filter Panel positioning */}
            <div style={{ position: 'relative', zIndex: 50, marginBottom: '16px' }}>
                <div className="toolbar-search" style={{ margin: 0, width: '280px' }}>
                    <FiSearch className="search-icon" />
                    <input
                        type="text"
                        placeholder="Search by employee, reason..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                    />
                </div>

                {/* Filter Panel (Absolute Overlay) */}
                {showFilters && (
                    <div className="filter-panel-overlay fade-in" ref={filterRef} style={{
                        position: 'absolute',
                        top: '100%',
                        left: '0',
                        width: '100%',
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
                            {/* Status */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</label>
                                <div style={{ position: 'relative', width: '160px' }}>
                                    <select
                                        value={filterInputs.status}
                                        onChange={(e) => setFilterInputs({ ...filterInputs, status: e.target.value })}
                                        style={{ appearance: 'none', width: '100%', padding: '0 32px 0 12px', height: '38px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                                    >
                                        <option value="">All Statuses</option>
                                        <option value="pending">Pending</option>
                                        <option value="approved">Approved</option>
                                        <option value="rejected">Rejected</option>
                                    </select>
                                    <FiChevronDown style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                </div>
                            </div>

                            {/* Department */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Department</label>
                                <div style={{ position: 'relative', width: '180px' }}>
                                    <select
                                        value={filterInputs.department}
                                        onChange={(e) => setFilterInputs({ ...filterInputs, department: e.target.value })}
                                        style={{ appearance: 'none', width: '100%', padding: '0 32px 0 12px', height: '38px', borderRadius: '6px', border: '1px solid #d1d5db' }}
                                    >
                                        <option value="">All Departments</option>
                                        <option value="IT">IT</option>
                                        <option value="HR">HR</option>
                                        <option value="Finance">Finance</option>
                                        <option value="Sales">Sales</option>
                                        <option value="Management">Management</option>
                                        <option value="Operations">Operations</option>
                                    </select>
                                    <FiChevronDown style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                                </div>
                            </div>

                            {/* Actions */}
                            <div style={{ marginLeft: 'auto', display: 'flex', gap: '12px' }}>
                                <button onClick={handleClearFilters} className="btn">Clear</button>
                                <button onClick={() => { handleApplyFilters(); setShowFilters(false); }} className="btn btn-primary">Apply</button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="leaves-content-wrapper">
                <BulkActionBar
                    selectedCount={selectedIds.length}
                    label="Manage selected leave requests"
                    onClear={clearSelection}
                >
                    <button
                        className="btn btn-sm"
                        onClick={() => handleBulkLeaveAction('approved')}
                        disabled={bulkProcessing || processing || initialLoading || loading}
                        style={{ background: '#10b981', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
                    >
                        Approve ({selectedIds.length})
                    </button>
                    <button
                        className="btn btn-sm"
                        onClick={() => handleBulkLeaveAction('rejected')}
                        disabled={bulkProcessing || processing || initialLoading || loading}
                        style={{ background: '#ef4444', color: 'white', border: 'none', fontWeight: 600, fontSize: '13px' }}
                    >
                        Reject ({selectedIds.length})
                    </button>
                </BulkActionBar>
                {initialLoading ? <Loader /> : (
                    <div className="table-container-responsive">
                        <table className="table">
                            <thead>
                                <tr>
                                    <th style={{ width: '40px', textAlign: 'center' }}>
                                        <SelectAllCheckbox
                                            checked={allVisibleSelected}
                                            indeterminate={someVisibleSelected}
                                            onChange={handleSelectAll}
                                        />
                                    </th>
                                    <th>Employee</th>
                                    <th>Type</th>
                                    <th>Start Date</th>
                                    <th>End Date</th>
                                    <th>Days</th>
                                    <th>Reason</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {loading ? (
                                    <tr><td colSpan="9" style={{ textAlign: 'center' }}><Loader /></td></tr>
                                ) : leaves.length > 0 ? (
                                    leavesPager.pageItems.map((leave) => (
                                        <tr
                                            key={leave._id}
                                            style={{
                                                backgroundColor: selectedIds.includes(leave._id) ? '#eff6ff' : undefined,
                                            }}
                                        >
                                            <td style={{ width: '40px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                                                {leave.status === 'pending' && !bulkProcessing && <RowCheckbox
                                                    checked={selectedIds.includes(leave._id)}
                                                    onChange={(e) => toggleSelect(leave._id, e)}
                                                />}
                                            </td>
                                            <td>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: '#e5e7eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        <FiUser size={16} />
                                                    </div>
                                                    <div>
                                                        <div style={{ fontWeight: 500 }}>{leave.employee?.user?.name || 'Unknown'}</div>
                                                        <div style={{ fontSize: '11px', color: '#6b7280' }}>{leave.employee?.employeeId || 'N/A'}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            <td style={{ textTransform: 'capitalize' }}>{leave.type}</td>
                                            <td>{formatDate(leave.startDate)}</td>
                                            <td>{formatDate(leave.endDate)}</td>
                                            <td>{leave.days}</td>
                                            <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{leave.reason}</td>
                                            <td><span className={`badge badge-${leave.status === 'approved' ? 'success' : leave.status === 'rejected' ? 'error' : 'warning'}`}>{leave.status}</span></td>
                                            <td>
                                                {leave.status === 'pending' && (
                                                    <div style={{ display: 'flex', gap: '8px' }}>
                                                        <button className="btn btn-sm btn-success" disabled={bulkProcessing || processing} onClick={() => { setApprovalComments(''); setDecisionError(''); setSelectedLeave(leave); setShowApprovalModal(true); }}>
                                                            <FiCheck /> Review
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr><td colSpan="9" style={{ textAlign: 'center' }}>No leave requests found</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
                <PaginationBar
                    page={leavesPager.page}
                    limit={leavesPager.limit}
                    total={leavesPager.total}
                    totalPages={leavesPager.totalPages}
                    onPageChange={leavesPager.setPage}
                    onLimitChange={leavesPager.setLimit}
                    itemLabel="leave requests"
                />
            </div>

            {/* Approval Modal */}
            <Modal isOpen={showApprovalModal} onClose={() => { if (!processing) setShowApprovalModal(false); }} title="Review Leave Request">
                {selectedLeave && (
                    <div>
                        <div style={{ marginBottom: '20px' }}>
                            <div style={{ marginBottom: '12px' }}>
                                <strong>Employee:</strong> {selectedLeave.employee?.employeeId || 'N/A'} {selectedLeave.employee?.user?.name && `(${selectedLeave.employee.user.name})`}
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <strong>Type:</strong> <span style={{ textTransform: 'capitalize' }}>{selectedLeave.type}</span>
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <strong>Period:</strong> {formatDate(selectedLeave.startDate)} to {formatDate(selectedLeave.endDate)}
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <strong>Days:</strong> {selectedLeave.days} day(s)
                            </div>
                            <div style={{ marginBottom: '12px' }}>
                                <strong>Reason:</strong>
                                <div style={{ marginTop: '8px', padding: '12px', background: 'var(--surface)', borderRadius: 'var(--radius)' }}>
                                    {selectedLeave.reason}
                                </div>
                            </div>
                        </div>

                        {decisionError && <p role="alert" className="hr-feedback">{decisionError}</p>}
                        <div className="form-group">
                            <label className="form-label">Comments (required for rejection)</label>
                            <textarea
                                className="form-textarea"
                                value={approvalComments}
                                onChange={(e) => setApprovalComments(e.target.value)}
                                placeholder="Add comments for approval/rejection..."
                                rows={3}
                            />
                        </div>

                        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                    if (processing) return;
                                    setShowApprovalModal(false);
                                    setApprovalComments('');
                                }}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="btn btn-danger"
                                disabled={processing} onClick={() => handleApproveReject('rejected')}
                            >
                                <FiX /> Reject
                            </button>
                            <button
                                type="button"
                                className="btn btn-success"
                                disabled={processing} onClick={() => handleApproveReject('approved')}
                            >
                                <FiCheck /> Approve
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
};

export default HRMLeaves;
