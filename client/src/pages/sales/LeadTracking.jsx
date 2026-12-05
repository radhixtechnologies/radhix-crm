import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiSearch, FiFilter, FiChevronDown, FiChevronUp, FiUsers, FiTarget, FiPhone, FiXCircle, FiCheckCircle, FiUser, FiClock } from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { useAuth } from '../../context/AuthContext';
import '../../styles/employee/timesheets.css';

const LeadTracking = () => {
    const navigate = useNavigate();
    const { roleSlug, isAdmin, isSuperAdmin } = useAuth();
    const canFilterOwners = isAdmin || isSuperAdmin || roleSlug === 'sales_manager' || roleSlug?.endsWith('_admin') || roleSlug?.endsWith('_manager');
    const [leads, setLeads] = useState([]);
    const [owners, setOwners] = useState([]);
    const [leadSummary, setLeadSummary] = useState({ total: 0, new: 0, contacted: 0, qualified: 0, converted: 0, lost: 0 });
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const filterRef = useRef(null);
    const buttonRef = useRef(null);

    const [filterInputs, setFilterInputs] = useState({
        temperature: 'all',
        status: 'all',
        owner: 'all',
        source: 'all',
    });

    const [activeFilters, setActiveFilters] = useState({
        temperature: 'all',
        status: 'all',
        owner: 'all',
        source: 'all',
    });

    const stages = [
        { id: 'new', label: 'New', color: '#3b82f6' },
        { id: 'contacted', label: 'Contacted', color: '#8b5cf6' },
        { id: 'qualified', label: 'Qualified', color: '#10b981' },
        { id: 'converted', label: 'Converted', color: '#16a34a' },
        { id: 'lost', label: 'Lost', color: '#ef4444' }
    ];

    useEffect(() => {
        fetchLeads();
        if (canFilterOwners) {
            salesService.getLeadOwners()
                .then((res) => {
                    if (res.data?.success) setOwners(res.data.data || []);
                })
                .catch(() => setOwners([]));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const fetchLeads = async () => {
        try {
            setLoading(true);
            const res = await salesService.getLeads({ limit: 500 });
            if (res.data.success) {
                setLeads(res.data.data || []);
                if (res.data.summary) {
                    setLeadSummary(res.data.summary);
                } else if (res.data.total) {
                    setLeadSummary(prev => ({ ...prev, total: res.data.total }));
                }
            }
        } catch (error) {
            console.error('Error fetching leads:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleStatusChange = async (leadId, newStatus) => {
        try {
            await salesService.changeLeadStatus(leadId, newStatus);
            setLeads(leads.map(lead =>
                lead._id === leadId ? { ...lead, status: newStatus } : lead
            ));
        } catch (error) {
            console.error('Error updating lead status:', error);
            alert('Failed to update lead status');
        }
    };

    const handleApplyFilters = () => {
        setActiveFilters(filterInputs);
    };

    const handleClearFilters = () => {
        const resetState = { temperature: 'all', status: 'all', owner: 'all', source: 'all' };
        setFilterInputs(resetState);
        setActiveFilters(resetState);
        setSearchTerm('');
    };

    const getActiveCount = () => {
        let count = 0;
        if (filterInputs.temperature !== 'all') count++;
        if (filterInputs.status !== 'all') count++;
        if (filterInputs.owner !== 'all') count++;
        if (filterInputs.source !== 'all') count++;
        return count;
    };

    const getLeadsByStage = (stageId) => {
        const q = searchTerm.trim().toLowerCase();
        return leads.filter(lead => {
            const matchesStage = lead.status === stageId;
            const ownerName = lead.assignedTo?.user?.name || lead.assignedTo?.employeeId || '';
            const matchesSearch = q === '' ||
                (lead.name || '').toLowerCase().includes(q) ||
                (lead.phone || '').toLowerCase().includes(q) ||
                (lead.email || '').toLowerCase().includes(q) ||
                (lead.company || '').toLowerCase().includes(q) ||
                ownerName.toLowerCase().includes(q);
            const matchesTemperature = activeFilters.temperature === 'all' || lead.leadTemperature === activeFilters.temperature;
            const matchesStatus = activeFilters.status === 'all' || lead.status === activeFilters.status;
            const leadOwnerId = String(lead.assignedTo?._id || lead.assignedTo || '');
            const matchesOwner = activeFilters.owner === 'all' ||
                (activeFilters.owner === 'unassigned' ? !leadOwnerId : leadOwnerId === activeFilters.owner);
            const matchesSource = activeFilters.source === 'all' || lead.source === activeFilters.source;

            return matchesStage && matchesSearch && matchesTemperature && matchesStatus && matchesOwner && matchesSource;
        });
    };

    const getTempEmoji = (temp) => {
        const emojis = {
            'cold': '🧊',
            'warm': '🟡',
            'hot': '🔥',
            'qualified': '✅'
        };
        return emojis[temp] || '🧊';
    };

    const getCurrencySymbol = (currency) => {
        const symbols = {
            'INR': '₹',
            'USD': '$',
            'EUR': '€',
            'GBP': '£',
            'AUD': 'A$',
            'CAD': 'C$'
        };
        return symbols[currency] || '₹';
    };

    const handleDragStart = (e, leadId) => {
        e.dataTransfer.setData('leadId', leadId);
    };

    const handleDragOver = (e) => {
        e.preventDefault();
    };

    const handleDrop = (e, newStatus) => {
        e.preventDefault();
        const leadId = e.dataTransfer.getData('leadId');
        handleStatusChange(leadId, newStatus);
    };

    return (
        <div className="timesheets-list-page">
            {/* Header */}
            <div className="timesheets-page-header">
                <div className="header-title-group">
                    <div className="title-text">
                        <h1 className="page-title">Lead Tracking</h1>
                        <p className="page-subtitle">Manage leads through their journey</p>
                    </div>
                </div>
                <div className="header-actions">
                    <button className="btn btn-primary" onClick={() => navigate('/sales/leads/new')}>
                        <FiPlus /> New Lead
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
            <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '16px',
                marginBottom: '24px'
            }}>
                {/* Total Leads */}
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
                            {leadSummary.total || leads.length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Total Leads
                        </div>
                    </div>
                </div>

                {/* New */}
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
                        <FiTarget />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {leadSummary.new ?? leads.filter(l => l.status === 'new').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            New
                        </div>
                    </div>
                </div>

                {/* Contacted */}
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
                        <FiPhone />
                    </div>
                    <div>
                        <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
                            {leadSummary.contacted ?? leads.filter(l => l.status === 'contacted').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Contacted
                        </div>
                    </div>
                </div>

                {/* Qualified & Converted */}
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
                        background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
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
                            {(leadSummary.qualified ?? leads.filter(l => l.status === 'qualified').length) + (leadSummary.converted ?? leads.filter(l => l.status === 'converted').length)}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Qualified / Won
                        </div>
                    </div>
                </div>

                {/* Lost */}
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
                            {leadSummary.lost ?? leads.filter(l => l.status === 'lost').length}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
                            Lost
                        </div>
                    </div>
                </div>
            </div>

            {/* Always-Visible Search & Quick Owner Filter Bar */}
            <div style={{
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
            }}>
                <div className="toolbar-search" style={{ margin: 0, flex: '1 1 260px', maxWidth: '340px' }}>
                    <FiSearch className="search-icon" />
                    <input
                        type="text"
                        placeholder="Search name, phone, email, owner..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {canFilterOwners && (
                        <select
                            aria-label="Filter tracking by sales owner"
                            value={activeFilters.owner}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFilterInputs((p) => ({ ...p, owner: val }));
                                setActiveFilters((p) => ({ ...p, owner: val }));
                            }}
                            style={{
                                height: '38px',
                                background: 'white',
                                border: '1px solid #d1d5db',
                                borderRadius: '8px',
                                padding: '0 12px',
                                fontSize: '13px',
                                color: '#374151',
                                fontWeight: 500,
                            }}
                        >
                            <option value="all">All Salespeople</option>
                            <option value="unassigned">Unassigned</option>
                            {owners.map((emp) => (
                                <option key={emp._id} value={emp._id}>
                                    {emp.user?.name || emp.employeeId}
                                </option>
                            ))}
                        </select>
                    )}
                    <select
                        aria-label="Filter tracking by source"
                        value={activeFilters.source}
                        onChange={(e) => {
                            const val = e.target.value;
                            setFilterInputs((p) => ({ ...p, source: val }));
                            setActiveFilters((p) => ({ ...p, source: val }));
                        }}
                        style={{
                            height: '38px',
                            background: 'white',
                            border: '1px solid #d1d5db',
                            borderRadius: '8px',
                            padding: '0 12px',
                            fontSize: '13px',
                            color: '#374151',
                            fontWeight: 500,
                        }}
                    >
                        <option value="all">All Sources</option>
                        <option value="meta">Meta Ads</option>
                        <option value="justdial">Justdial</option>
                        <option value="indiamart">IndiaMART</option>
                        <option value="website">Website</option>
                        <option value="referral">Referral</option>
                        <option value="phone">Phone Call</option>
                        <option value="other">Other</option>
                    </select>
                </div>
            </div>

            {/* Filter Panel */}
            <div style={{ position: 'relative', zIndex: 50 }}>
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

                            {/* Temperature Filter */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Temperature</label>
                                <div style={{ position: 'relative', width: '140px' }}>
                                    <select
                                        value={filterInputs.temperature}
                                        onChange={(e) => setFilterInputs({ ...filterInputs, temperature: e.target.value })}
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
                                        <option value="all">All</option>
                                        <option value="cold">🧊 Cold</option>
                                        <option value="warm">🟡 Warm</option>
                                        <option value="hot">🔥 Hot</option>
                                        <option value="qualified">✅ Qualified</option>
                                    </select>
                                    <FiChevronDown style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', pointerEvents: 'none' }} />
                                </div>
                            </div>

                            {/* Status Filter */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Status</label>
                                <div style={{ position: 'relative', width: '140px' }}>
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
                                        <option value="all">All Statuses</option>
                                        <option value="new">New</option>
                                        <option value="contacted">Contacted</option>
                                        <option value="qualified">Qualified</option>
                                        <option value="converted">Converted</option>
                                        <option value="lost">Lost</option>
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
                                        transition: 'color 0.2s',
                                        whiteSpace: 'nowrap'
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
                                        background: '#2563eb',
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

            {/* Kanban Board */}
            {loading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '40px' }}>
                    Loading leads...
                </div>
            ) : (
                <div style={{ overflowX: 'auto', padding: '0 0 24px 0' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(225px, 1fr))', gap: '16px', width: '100%' }}>
                        {stages.map(stage => {
                            const stageLeads = getLeadsByStage(stage.id);
                            return (
                                <div
                                    key={stage.id}
                                    style={{
                                        background: 'white',
                                        borderRadius: '12px',
                                        border: '1px solid #e5e7eb',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        minHeight: '600px'
                                    }}
                                    onDragOver={handleDragOver}
                                    onDrop={(e) => handleDrop(e, stage.id)}
                                >
                                    <div style={{
                                        padding: '16px',
                                        borderBottom: '1px solid #e5e7eb',
                                        borderTop: `3px solid ${stage.color}`,
                                        borderTopLeftRadius: '12px',
                                        borderTopRightRadius: '12px'
                                    }}>
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            fontSize: '15px',
                                            fontWeight: 600,
                                            color: '#111827'
                                        }}>
                                            <span>{stage.label}</span>
                                            <span style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                minWidth: '24px',
                                                height: '24px',
                                                padding: '0 8px',
                                                background: '#f3f4f6',
                                                color: '#6b7280',
                                                fontSize: '12px',
                                                fontWeight: 600,
                                                borderRadius: '12px'
                                            }}>{stageLeads.length}</span>
                                        </div>
                                    </div>

                                    <div style={{
                                        flex: 1,
                                        overflowY: 'auto',
                                        padding: '12px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '12px'
                                    }}>
                                        {stageLeads.length === 0 ? (
                                            <div style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                padding: '40px 20px',
                                                textAlign: 'center',
                                                color: '#9ca3af',
                                                fontSize: '13px'
                                            }}>
                                                No {stage.label.toLowerCase()} leads
                                            </div>
                                        ) : (
                                            stageLeads.map(lead => (
                                                <div
                                                    key={lead._id}
                                                    draggable
                                                    onDragStart={(e) => handleDragStart(e, lead._id)}
                                                    onClick={() => navigate(`/sales/leads/${lead._id}`)}
                                                    style={{
                                                        background: 'white',
                                                        border: '1px solid #e5e7eb',
                                                        borderRadius: '10px',
                                                        padding: '14px',
                                                        cursor: 'grab',
                                                        transition: 'all 0.2s'
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.1)';
                                                        e.currentTarget.style.transform = 'translateY(-2px)';
                                                        e.currentTarget.style.borderColor = '#667eea';
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        e.currentTarget.style.boxShadow = 'none';
                                                        e.currentTarget.style.transform = 'translateY(0)';
                                                        e.currentTarget.style.borderColor = '#e5e7eb';
                                                    }}
                                                >
                                                    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
                                                        <span style={{ fontSize: '16px', flexShrink: 0 }}>
                                                            {getTempEmoji(lead.leadTemperature)}
                                                        </span>
                                                        <h4 style={{ fontSize: '14px', fontWeight: 600, color: '#111827', margin: 0, lineHeight: 1.4, flex: 1 }}>
                                                            {lead.name}
                                                        </h4>
                                                    </div>

                                                    {lead.company && (
                                                        <p style={{ fontSize: '12.5px', color: '#6b7280', margin: '0 0 6px 0', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            {lead.company}
                                                        </p>
                                                    )}

                                                    {(lead.phone || lead.followUpDate) && (
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '8px', fontSize: '12px', color: '#475569' }}>
                                                            {lead.phone && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                    <FiPhone size={11} /> {lead.phone}
                                                                </span>
                                                            )}
                                                            {lead.followUpDate && (
                                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#2563eb', fontWeight: 600 }}>
                                                                    <FiClock size={11} /> {new Date(lead.followUpDate).toISOString().slice(0, 10)}
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    <div style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'space-between',
                                                        gap: '8px',
                                                        paddingTop: '10px',
                                                        borderTop: '1px solid #f3f4f6',
                                                        fontSize: '12px',
                                                        color: '#6b7280'
                                                    }}>
                                                        <span style={{ fontWeight: 600, color: '#667eea' }}>
                                                            {getCurrencySymbol(lead.currency)}{lead.value?.toLocaleString() || 0}
                                                        </span>
                                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', maxWidth: '120px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                            <FiUser size={11} /> {lead.assignedTo?.user?.name || lead.assignedTo?.employeeId || 'Unassigned'}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default LeadTracking;
