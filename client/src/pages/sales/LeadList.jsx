import SavedFilters from '../../components/common/SavedFilters';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiPlus, FiGrid, FiList, FiDownload, FiUpload, FiX, FiChevronDown, FiChevronUp, FiUsers, FiCheckCircle, FiTarget, FiTrendingUp, FiCpu, FiClock, FiAlertCircle, FiActivity } from 'react-icons/fi';
import { FaFacebook, FaWhatsapp } from 'react-icons/fa';
import { salesService, normalizeSalesListResponse } from '../../services/salesService';
import { freelancerService } from '../../services/freelancerService';
import { marketingService } from '../../services/marketingService';
import { aiCallingService } from '../../services/aiCallingService';
import LeadTable from '../../components/Sales/LeadTable';
import LeadKanban from '../../components/Sales/LeadKanban';
import LeadFollowUpDrawer from '../../components/Sales/LeadFollowUpDrawer';
import ConvertLeadModal from '../../components/Sales/ConvertLeadModal';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import ImportLeadsModal from '../../components/Sales/ImportLeadsModal';
import MetaAdsModal from '../../components/Sales/MetaAdsModal';
import JustdialSyncModal from '../../components/Sales/JustdialSyncModal';
import WhatsAppBroadcastModal from '../../components/marketing/WhatsAppBroadcastModal';
import ScheduleFollowUpModal from '../../components/Sales/ScheduleFollowUpModal';
import SalesWorkflowStepper from '../../components/Sales/SalesWorkflowStepper';
import Loader from '../../components/common/Loader';
import Modal from '../../components/common/Modal';
import { useAuth } from '../../context/AuthContext';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const LeadList = () => {
  const navigate = useNavigate();
  const { user, roleSlug, isAdmin, canDo } = useAuth();
  const canCreateLead = canDo('sales', 'create');
  const canImportLeads = canDo('sales', 'create', 'leads_import');
  const canExportLeads = canDo('sales', 'export', 'leads_export');
  const canMetaSync = canDo('sales', 'view', 'meta_sync');
  const canPowerDialer = canDo('sales', 'view', 'power_dialer');
  const canDailyActivity = canDo('sales', 'view', 'daily_activity');
  const isSalesRep = roleSlug === 'sales_employee' ||
    (roleSlug === 'employee' && user?.department?.toLowerCase() === 'sales');
  const [board, setBoard] = useState(false);
  const [leads, setLeads] = useState([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  // Split state for Search (Instant/Debounced) vs Filters (Manual Apply)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // UI State for inputs
  const [filterInputs, setFilterInputs] = useState({
    sortBy: 'newest',
    status: '',
    source: '',
    campaign: '',
    owner: '',
    followUpBucket: '',
    touchedToday: '',
    dateField: 'createdAt',
    dateFrom: '',
    dateTo: ''
  });

  // API State for active filters
  const [activeFilters, setActiveFilters] = useState({
    sortBy: 'newest',
    status: '',
    source: '',
    campaign: '',
    owner: '',
    followUpBucket: '',
    touchedToday: '',
    dateField: 'createdAt',
    dateFrom: '',
    dateTo: ''
  });

  // Debounce Search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery === debouncedSearch) return;
      setPagination(prev => ({ ...prev, page: 1 }));
      setSelectedLeads([]);
      setDebouncedSearch(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery, debouncedSearch]);

  const [campaigns, setCampaigns] = useState([]);
  const [owners, setOwners] = useState([]);
  const [selectedLeads, setSelectedLeads] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 50, total: 0, pages: 0 });
  const [leadSummary, setLeadSummary] = useState({ total: 0, new: 0, qualified: 0, converted: 0 });
  const [showImportModal, setShowImportModal] = useState(false);
  const [showMetaModal, setShowMetaModal] = useState(false);
  const [showJustdialModal, setShowJustdialModal] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showMyLeadsOnly, setShowMyLeadsOnly] = useState(isSalesRep);
  const [bulkEmployeeId, setBulkEmployeeId] = useState('');
  const [bulkProcessing, setBulkProcessing] = useState(false);
  const [bulkFeedback, setBulkFeedback] = useState(null);
  const [showBulkAssignModal, setShowBulkAssignModal] = useState(false);
  const [freelancersList, setFreelancersList] = useState([]);
  const [showBulkFreelancerModal, setShowBulkFreelancerModal] = useState(false);
  const [bulkFreelancerId, setBulkFreelancerId] = useState('');
  const [showWhatsAppBroadcastModal, setShowWhatsAppBroadcastModal] = useState(false);
  const [followUpTargetLead, setFollowUpTargetLead] = useState(null);
  const [drawerLead, setDrawerLead] = useState(null);
  const [convertTargetLead, setConvertTargetLead] = useState(null);

  const handleExportCsv = async () => {
    try {
      setExporting(true);
      const exportParams = {
        search: debouncedSearch,
        ...activeFilters,
        myLeads: showMyLeadsOnly,
        instituteInquiry: false,
      };
      const res = await salesService.exportLeadsCsv(exportParams);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `Leads_Export_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Filtered leads exported to CSV.');
    } catch (err) {
      console.error('Export failed:', err);
      toast.error('Failed to export leads. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  useEffect(() => {
    if (isSalesRep) setShowMyLeadsOnly(true);
  }, [isSalesRep]);

  // Initial load
  useEffect(() => {
    fetchCampaigns();
    fetchOwners();
    if (isAdmin || roleSlug === 'super_admin' || roleSlug === 'admin' || roleSlug?.endsWith('_manager')) {
      freelancerService.getFreelancers().then((r) => setFreelancersList(r.data?.data || [])).catch(() => setFreelancersList([]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);


  const fetchCampaigns = async () => {
    try {
      const res = await marketingService.getCampaigns();
      if (res.data.success) {
        // Handle both possible response structures
        const campaignsData = res.data.data?.campaigns || res.data.data || [];
        setCampaigns(Array.isArray(campaignsData) ? campaignsData : []);
      }
    } catch (error) {
      console.error('Error fetching campaigns:', error);
      setCampaigns([]); // Set empty array on error
    }
  };

  const fetchOwners = async () => {
    if (!isAdmin && roleSlug !== 'super_admin' && roleSlug !== 'admin' && !roleSlug?.endsWith('_manager')) return;
    try {
      const response = await salesService.getLeadOwners();
      setOwners(response.data?.data || []);
    } catch (error) {
      console.error('Error fetching Sales owners:', error);
      setOwners([]);
    }
  };

  const requestId = useRef(0);
  const fetchLeads = useCallback(async (isInitialLoad = false) => {
    const id = ++requestId.current;
    try {
      if (isInitialLoad) setInitialLoading(true);
      else setLoading(true);
      setLoadError('');

      const params = {
        page: pagination.page,
        limit: pagination.limit,
        search: debouncedSearch,
        ...activeFilters,
        myLeads: showMyLeadsOnly,
        instituteInquiry: false
      };

      const res = await salesService.getLeads(params);
      if (id !== requestId.current) return;
      const normalized = normalizeSalesListResponse(res);
      if (normalized.success) {
        setLeads(normalized.data || []);
        if (res.data?.summary) {
          setLeadSummary(res.data.summary);
        } else {
          setLeadSummary({
            total: normalized.total,
            new: normalized.total,
            qualified: 0,
            converted: 0,
          });
        }
        setPagination(prev => ({
          ...prev,
          page: Math.min(normalized.page, Math.max(1, normalized.pages || 1)),
          limit: normalized.limit || prev.limit,
          total: normalized.total,
          pages: normalized.pages,
        }));
      } else {
        setLoadError(res?.data?.message || 'Unable to load leads right now.');
      }
    } catch (error) {
      if (id !== requestId.current) return;
      console.error('Error fetching leads:', error);
      const message = error?.response?.data?.message || error?.message || 'Failed to load leads. Please check your connection or permissions.';
      setLoadError(message);
      setLeads([]);
      setPagination(prev => ({ ...prev, total: 0, pages: 0 }));
    } finally {
      if (id === requestId.current) {
        setInitialLoading(false);
        setLoading(false);
      }
    }
  }, [debouncedSearch, activeFilters, pagination.page, pagination.limit, showMyLeadsOnly]);

  useEffect(() => {
    const refresh = () => fetchLeads(false);
    window.addEventListener('lead-stages-refreshed', refresh);
    return () => window.removeEventListener('lead-stages-refreshed', refresh);
  }, [fetchLeads]);

  useEffect(() => {
    fetchLeads(requestId.current === 0);
    return () => { requestId.current += 1; };
  }, [fetchLeads]);

  useEffect(() => { setSelectedLeads([]); }, [activeFilters, showMyLeadsOnly]);

  const applyLeadFilterPatch = (patch) => {
    setFilterInputs((prev) => ({ ...prev, ...patch }));
    setActiveFilters((prev) => ({ ...prev, ...patch }));
    setPagination((prev) => ({ ...prev, page: 1 }));
    setSelectedLeads([]);
  };

  const handleClearFilters = () => {
    const resetState = { sortBy: 'newest', status: '', source: '', campaign: '', owner: '', followUpBucket: '', touchedToday: '', dateField: 'createdAt', dateFrom: '', dateTo: '' };
    setPagination(prev => ({ ...prev, page: 1 }));
    setShowMyLeadsOnly(isSalesRep);
    setFilterInputs(resetState);
    setActiveFilters(resetState);
    setSearchQuery('');
    setDebouncedSearch('');
    setSelectedLeads([]);
  };

  const handleConvertFromList = async (conversionData) => {
    if (!convertTargetLead?._id) return;
    const res = await salesService.convertLead(convertTargetLead._id, conversionData);
    if (res.data?.success) {
      const createdDeal = res.data.data?.deal;
      const createdClient = res.data.data?.client;
      toast.success(
        createdDeal && createdClient
          ? `Converted ${convertTargetLead.name} to Client + Deal!`
          : createdDeal
            ? `Converted ${convertTargetLead.name} to Deal!`
            : `Converted ${convertTargetLead.name} to Client!`
      );
      setConvertTargetLead(null);
      setDrawerLead(null);
      await fetchLeads(false);
    }
  };

  const getActiveCount = (filters = filterInputs) => {
    const fields = ['status', 'source', 'campaign', 'owner', 'followUpBucket', 'touchedToday', 'dateFrom', 'dateTo'];
    return fields.filter(key => filters[key]).length + Number(showMyLeadsOnly && !isSalesRep);
  };

  const handleDelete = async (id) => {
    try {
      await salesService.deleteLead(id);
      toast.success('Lead deleted successfully.');
      await fetchLeads(false);
      return true;
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete lead.');
      return false;
    }
  };

  const handleBulkAssignFreelancer = async () => {
    if (!bulkFreelancerId || selectedLeads.length === 0) return;
    try {
      setBulkProcessing(true);
      const res = await freelancerService.bulkAssignLeads(bulkFreelancerId, selectedLeads);
      toast.success(res.data?.message || `Assigned ${selectedLeads.length} lead(s) to freelancer!`);
      setSelectedLeads([]);
      setBulkFreelancerId('');
      setShowBulkFreelancerModal(false);
      fetchLeads(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to assign leads to freelancer.');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkAssign = async () => {
    if (!bulkEmployeeId) {
      alert('Please select an employee to assign leads to.');
      return;
    }
    if (selectedLeads.length === 0) return;

    try {
      setBulkProcessing(true);
      const res = await salesService.bulkAssignLeads(selectedLeads, bulkEmployeeId);
      if (res.data?.success) {
        setBulkFeedback({ type: 'success', message: res.data.message || `Assigned ${selectedLeads.length} leads successfully!` });
        setSelectedLeads([]);
        setBulkEmployeeId('');
        setShowBulkAssignModal(false);
        fetchLeads(false);
        setTimeout(() => setBulkFeedback(null), 4000);
      }
    } catch (err) {
      console.error('Bulk assign error:', err);
      alert(err.response?.data?.message || 'Failed to assign selected leads');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkStatusChange = async (newStatus) => {
    if (!newStatus) return;
    if (selectedLeads.length === 0) return;

    try {
      setBulkProcessing(true);
      const res = await salesService.bulkUpdateStatus(selectedLeads, newStatus);
      if (res.data?.success) {
        setBulkFeedback({ type: 'success', message: res.data.message || `Updated status for ${selectedLeads.length} leads!` });
        setSelectedLeads([]);
        fetchLeads(false);
        setTimeout(() => setBulkFeedback(null), 4000);
      }
    } catch (err) {
      console.error('Bulk status error:', err);
      alert(err.response?.data?.message || 'Failed to update status for selected leads');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!window.confirm(`Are you sure you want to delete ${selectedLeads.length} selected leads?`)) return;

    try {
      setBulkProcessing(true);
      const res = await salesService.bulkDeleteLeads(selectedLeads);
      if (res.data?.success) {
        setBulkFeedback({ type: 'success', message: `Deleted ${selectedLeads.length} leads successfully!` });
        setSelectedLeads([]);
        fetchLeads(false);
        setTimeout(() => setBulkFeedback(null), 4000);
      }
    } catch (err) {
      console.error('Bulk delete error:', err);
      alert(err.response?.data?.message || 'Failed to delete selected leads');
    } finally {
      setBulkProcessing(false);
    }
  };

  const handleBulkAiCall = async () => {
    if (selectedLeads.length === 0) return;
    try {
      setBulkProcessing(true);
      const cfgRes = await aiCallingService.getConfig();
      const cfg = cfgRes.data?.data;
      const isLiveReady = Boolean(cfg?.enabled && cfg?.provider !== 'simulator' && cfg?.hasApiKey && cfg?.agentId);
      const confirmMsg = isLiveReady
        ? `Start live AI Voice Calls via ${cfg.provider.toUpperCase()} for ${selectedLeads.length} selected lead(s)?`
        : `Live AI provider is not configured yet. Run ${selectedLeads.length} lead(s) in CRM Test Simulator mode?`;
      if (!window.confirm(confirmMsg)) return;

      const res = await aiCallingService.bulkTriggerCalls({
        leadIds: selectedLeads,
        simulate: !isLiveReady,
      });
      if (res.data) {
        setBulkFeedback({
          type: res.data.initiatedCount > 0 ? 'success' : 'error',
          message: res.data.message || `Initiated AI calls for ${res.data.initiatedCount} lead(s). Check AI Calling Console for live logs.`,
        });
        setSelectedLeads([]);
        setTimeout(() => setBulkFeedback(null), 6000);
      }
    } catch (err) {
      console.error('Bulk AI call error:', err);
      alert(err.response?.data?.message || 'Failed to initiate bulk AI calls');
    } finally {
      setBulkProcessing(false);
    }
  };

  return (
    <div className="timesheets-list-page">
      <SalesWorkflowStepper active="leads" />
      {/* Header Row */}
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <div className="title-text">
            <h1 className="page-title">Leads</h1>
            <p className="page-subtitle">Manage and track your pipeline</p>
          </div>
        </div>
        <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', position: 'relative' }}>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => setToolsMenuOpen((o) => !o)}
            aria-expanded={toolsMenuOpen}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}
          >
            Tools {toolsMenuOpen ? <FiChevronUp /> : <FiChevronDown />}
          </button>
          {canImportLeads && (
            <button className="btn btn-outline" onClick={() => setShowImportModal(true)} title="Import leads from Excel, CSV, or Paste Notes">
              <FiUpload /> Import
            </button>
          )}
          {canCreateLead && (
            <button className="btn btn-primary" onClick={() => navigate('/sales/leads/new')}>
              <FiPlus /> Add Lead
            </button>
          )}
          {toolsMenuOpen && (
            <>
              <div
                style={{ position: 'fixed', inset: 0, zIndex: 998 }}
                onClick={() => setToolsMenuOpen(false)}
              />
              <div
                role="menu"
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 6px)',
                  right: 0,
                  minWidth: 215,
                  background: 'var(--surface, #ffffff)',
                  border: '1px solid var(--border, #e2e8f0)',
                  borderRadius: 12,
                  boxShadow: '0 18px 40px rgba(15, 23, 42, 0.14)',
                  padding: 6,
                  zIndex: 999,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                {[
                  { label: 'Go to Follow-ups', icon: <FiClock />, onClick: () => navigate('/sales/followups'), show: true },
                  { label: 'Open Power Dialer', icon: <FiActivity />, onClick: () => navigate('/sales/power-dialer'), show: canPowerDialer },
                  { label: 'Daily Activity Log', icon: <FiActivity />, onClick: () => navigate('/sales/daily-activity'), show: canDailyActivity },
                  { label: 'Sales Flow Guide', icon: <FiTarget />, onClick: () => navigate('/sales/workflow'), show: true },
                  { label: 'Meta Ads Sync', icon: <FaFacebook color="#1877f2" />, onClick: () => setShowMetaModal(true), show: canMetaSync },
                  { label: 'Justdial Sync', icon: <FiUsers color="#d97706" />, onClick: () => setShowJustdialModal(true), show: canMetaSync },
                  { label: exporting ? 'Exporting CSV...' : 'Export Leads CSV', icon: <FiDownload />, onClick: handleExportCsv, disabled: exporting, show: canExportLeads },
                ].filter((item) => item.show).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    role="menuitem"
                    disabled={item.disabled}
                    onClick={() => {
                      setToolsMenuOpen(false);
                      item.onClick();
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 9,
                      padding: '8px 11px',
                      border: 'none',
                      borderRadius: 8,
                      background: 'transparent',
                      color: 'var(--text-primary, #0f172a)',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '12px 16px',
            marginBottom: '16px',
            borderRadius: '10px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '13px',
            fontWeight: 500,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FiAlertCircle size={16} style={{ flexShrink: 0 }} />
            {loadError}
          </span>
          <button
            type="button"
            onClick={() => setLoadError('')}
            aria-label="Dismiss error"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#991b1b',
              cursor: 'pointer',
              padding: '2px',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <FiX size={16} />
          </button>
        </div>
      )}

      <SavedFilters
        screen="leads"
        filters={{ ...activeFilters, myLeads: Boolean(showMyLeadsOnly) }}
        onApply={({ myLeads, ...next }) => {
          setFilterInputs(next);
          setActiveFilters(next);
          setShowMyLeadsOnly(isSalesRep || myLeads);
          setSearchQuery('');
          setDebouncedSearch('');
          setPagination(prev => ({ ...prev, page: 1 }));
          setSelectedLeads([]);
        }}
      />
      {/* Stats Cards */}
      <div className="workspace-metrics" style={{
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
              {leadSummary.total || pagination.total || leads.length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Total Leads
            </div>
          </div>
        </div>

        {/* New Leads */}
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

        {/* Qualified */}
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
            <FiTrendingUp />
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {leadSummary.qualified ?? leads.filter(l => l.status === 'qualified').length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Qualified
            </div>
          </div>
        </div>

        {/* Converted */}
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
              {leadSummary.converted ?? leads.filter(l => l.status === 'converted').length}
            </div>
            <div style={{ fontSize: '13px', color: '#6b7280', fontWeight: '500' }}>
              Converted
            </div>
          </div>
        </div>
      </div>

      {/* Unified Command Filter Bar */}
      <SalesFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Search lead name, phone, email, company..."
        quickFilters={[
          {
            id: 'all',
            label: 'All Leads',
            count: leadSummary.total || pagination.total || 0,
            active: !activeFilters.followUpBucket && !activeFilters.touchedToday,
            onClick: () => applyLeadFilterPatch({ followUpBucket: '', touchedToday: '' }),
          },
          {
            id: 'today',
            label: 'Call Today',
            tone: 'warning',
            active: activeFilters.followUpBucket === 'today',
            onClick: () => applyLeadFilterPatch({ followUpBucket: activeFilters.followUpBucket === 'today' ? '' : 'today', touchedToday: '' }),
          },
          {
            id: 'tomorrow',
            label: 'Tomorrow (Next Day)',
            tone: 'success',
            active: activeFilters.followUpBucket === 'tomorrow',
            onClick: () => applyLeadFilterPatch({ followUpBucket: activeFilters.followUpBucket === 'tomorrow' ? '' : 'tomorrow', touchedToday: '' }),
          },
          {
            id: 'overdue',
            label: 'Overdue Call',
            tone: 'danger',
            active: activeFilters.followUpBucket === 'overdue',
            onClick: () => applyLeadFilterPatch({ followUpBucket: activeFilters.followUpBucket === 'overdue' ? '' : 'overdue', touchedToday: '' }),
          },
          {
            id: 'upcoming',
            label: 'Upcoming',
            tone: 'primary',
            active: activeFilters.followUpBucket === 'upcoming',
            onClick: () => applyLeadFilterPatch({ followUpBucket: activeFilters.followUpBucket === 'upcoming' ? '' : 'upcoming', touchedToday: '' }),
          },
          {
            id: 'worked-today',
            label: 'Worked Today',
            tone: 'success',
            active: activeFilters.touchedToday === 'true',
            onClick: () => {
              const nextTouched = activeFilters.touchedToday === 'true' ? '' : 'true';
              applyLeadFilterPatch({
                followUpBucket: '',
                touchedToday: nextTouched,
                ...(nextTouched ? { sortBy: 'activity-recent' } : {}),
              });
            },
          },
        ]}
        rightSlot={
          !isSalesRep ? (
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: '999px',
                border: showMyLeadsOnly ? '1px solid #2563eb' : '1px solid var(--border-color, #cbd5e1)',
                background: showMyLeadsOnly ? 'rgba(37, 99, 235, 0.1)' : 'transparent',
                color: showMyLeadsOnly ? '#2563eb' : 'var(--text-main, #334155)',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={showMyLeadsOnly}
                onChange={() => {
                  setPagination((prev) => ({ ...prev, page: 1 }));
                  setShowMyLeadsOnly((prev) => !prev);
                }}
              />
              <span>My Leads Only</span>
            </label>
          ) : null
        }
        filters={[
          {
            key: 'status',
            label: 'Status',
            value: activeFilters.status,
            onChange: (val) => applyLeadFilterPatch({ status: val }),
            options: [
              { value: '', label: 'All Statuses' },
              { value: 'new', label: 'New' },
              { value: 'contacted', label: 'Contacted' },
              { value: 'qualified', label: 'Qualified' },
              { value: 'converted', label: 'Converted (Won)' },
              { value: 'lost', label: 'Lost' },
            ],
          },
          {
            key: 'source',
            label: 'Source',
            value: activeFilters.source,
            onChange: (val) => applyLeadFilterPatch({ source: val }),
            options: [
              { value: '', label: 'All Sources' },
              { value: 'meta', label: 'Meta Ads (FB / IG)' },
              { value: 'justdial', label: 'Justdial' },
              { value: 'indiamart', label: 'IndiaMART' },
              { value: 'tradeindia', label: 'TradeIndia' },
              { value: 'website', label: 'Website' },
              { value: 'referral', label: 'Referral' },
              { value: 'social-media', label: 'Social Media' },
              { value: 'campaign', label: 'Campaign' },
              { value: 'email', label: 'Email' },
              { value: 'phone', label: 'Phone Call' },
              { value: 'webhook', label: 'Webhook' },
              { value: 'api', label: 'API' },
              { value: 'freelancer', label: 'Freelancer' },
              { value: 'other', label: 'Other' },
            ],
          },
          ...(isAdmin && owners.length > 0
            ? [
                {
                  key: 'owner',
                  label: 'Owner',
                  value: activeFilters.owner,
                  onChange: (val) => applyLeadFilterPatch({ owner: val }),
                  options: [
                    { value: '', label: 'All Owners' },
                    ...owners.map((o) => ({ value: o._id, label: o.user?.name || o.employeeId })),
                  ],
                },
              ]
            : []),
          ...(Array.isArray(campaigns) && campaigns.length > 0
            ? [
                {
                  key: 'campaign',
                  label: 'Campaign',
                  value: activeFilters.campaign,
                  onChange: (val) => applyLeadFilterPatch({ campaign: val }),
                  options: [
                    { value: '', label: 'All Campaigns' },
                    ...campaigns.map((c) => ({ value: c._id, label: c.name })),
                  ],
                },
              ]
            : []),
          {
            key: 'sortBy',
            label: 'Sort By',
            value: activeFilters.sortBy,
            onChange: (val) => applyLeadFilterPatch({ sortBy: val }),
            options: [
              { value: 'newest', label: 'Newest First' },
              { value: 'activity-recent', label: 'Recent Activity' },
              { value: 'followup-soon', label: 'Next Follow-up Soon' },
              { value: 'value-high', label: 'Value: High to Low' },
              { value: 'oldest', label: 'Oldest First' },
            ],
          },
        ]}
        dateRange={{
          dateField: activeFilters.dateField,
          dateFieldOptions: [
            { value: 'createdAt', label: 'Created Date' },
            { value: 'activity', label: 'Activity / Remark Date' },
            { value: 'followUpDate', label: 'Follow-up Date' },
          ],
          onDateFieldChange: (val) => applyLeadFilterPatch({ dateField: val }),
          dateFrom: activeFilters.dateFrom,
          dateTo: activeFilters.dateTo,
          onDateFromChange: (val) => applyLeadFilterPatch({ dateFrom: val }),
          onDateToChange: (val) => applyLeadFilterPatch({ dateTo: val }),
        }}
        activeChips={[
          ...(debouncedSearch ? [{ key: 'search', label: 'Search', value: debouncedSearch, onRemove: () => { setSearchQuery(''); setDebouncedSearch(''); } }] : []),
          ...(activeFilters.status ? [{ key: 'status', label: 'Status', value: activeFilters.status, onRemove: () => applyLeadFilterPatch({ status: '' }) }] : []),
          ...(activeFilters.source ? [{ key: 'source', label: 'Source', value: activeFilters.source, onRemove: () => applyLeadFilterPatch({ source: '' }) }] : []),
          ...(activeFilters.followUpBucket ? [{ key: 'bucket', label: 'Follow-up', value: activeFilters.followUpBucket === 'tomorrow' ? 'Tomorrow (Next Day)' : activeFilters.followUpBucket, onRemove: () => applyLeadFilterPatch({ followUpBucket: '' }) }] : []),
          ...(activeFilters.touchedToday ? [{ key: 'touched', label: 'Activity', value: 'Worked Today', onRemove: () => applyLeadFilterPatch({ touchedToday: '' }) }] : []),
          ...(activeFilters.owner ? [{ key: 'owner', label: 'Owner', value: owners.find((o) => o._id === activeFilters.owner)?.user?.name || 'Selected', onRemove: () => applyLeadFilterPatch({ owner: '' }) }] : []),
          ...(activeFilters.campaign ? [{ key: 'campaign', label: 'Campaign', value: campaigns.find((c) => c._id === activeFilters.campaign)?.name || 'Selected', onRemove: () => applyLeadFilterPatch({ campaign: '' }) }] : []),
          ...(activeFilters.dateFrom ? [{ key: 'dateFrom', label: 'From', value: activeFilters.dateFrom, onRemove: () => applyLeadFilterPatch({ dateFrom: '' }) }] : []),
          ...(activeFilters.dateTo ? [{ key: 'dateTo', label: 'To', value: activeFilters.dateTo, onRemove: () => applyLeadFilterPatch({ dateTo: '' }) }] : []),
          ...(showMyLeadsOnly && !isSalesRep ? [{ key: 'myLeads', label: 'Scope', value: 'My Leads', onRemove: () => setShowMyLeadsOnly(false) }] : []),
        ]}
        onClearAll={handleClearFilters}
        totalCount={pagination.total || leads.length}
        resultLabel="leads"
      />

      {/* Content */}
      <div>
        {/* Feedback Alert */}
        {bulkFeedback && (
          <div style={{
            padding: '12px 16px',
            marginBottom: '16px',
            borderRadius: '8px',
            background: bulkFeedback.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${bulkFeedback.type === 'success' ? '#10b981' : '#ef4444'}`,
            color: bulkFeedback.type === 'success' ? '#065f46' : '#991b1b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '14px',
            fontWeight: 500
          }}>
            <span>✓ {bulkFeedback.message}</span>
            <button
              onClick={() => setBulkFeedback(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
            >
              <FiX />
            </button>
          </div>
        )}

        {/* Bulk Selection Bar */}
        {selectedLeads.length > 0 && (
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
              <span style={{
                background: '#3b82f6',
                color: 'white',
                padding: '2px 10px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 700
              }}>
                {selectedLeads.length} Selected
              </span>
              <span style={{ fontSize: '13px', color: '#cbd5e1' }}>
                Manage or route chosen leads to team
              </span>
              <button
                onClick={() => setSelectedLeads([])}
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
                onClick={() => setShowWhatsAppBroadcastModal(true)}
                disabled={bulkProcessing}
                style={{
                  background: '#25D366',
                  color: 'white',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <FaWhatsapp size={15} /> WhatsApp Broadcast ({selectedLeads.length})
              </button>

              <button
                className="btn btn-sm"
                onClick={handleBulkAiCall}
                disabled={bulkProcessing}
                style={{
                  background: 'linear-gradient(135deg, #4f46e5 0%, #2563eb 100%)',
                  color: 'white',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <FiCpu size={14} /> AI Call ({selectedLeads.length})
              </button>

              <button
                className="btn btn-sm"
                onClick={() => setShowBulkAssignModal(true)}
                disabled={bulkProcessing}
                style={{
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  fontWeight: 600,
                  fontSize: '13px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <FiUsers /> Assign to Sales Rep
              </button>
              {(isAdmin || roleSlug === 'super_admin' || roleSlug === 'admin' || roleSlug?.endsWith('_manager')) && (
                <button
                  className="btn btn-sm"
                  onClick={() => setShowBulkFreelancerModal(true)}
                  disabled={bulkProcessing}
                  style={{
                    background: '#7c3aed',
                    color: 'white',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '13px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <FiUsers /> Assign to Freelancer
                </button>
              )}

              <select
                onChange={(e) => {
                  if (e.target.value) handleBulkStatusChange(e.target.value);
                }}
                disabled={bulkProcessing}
                defaultValue=""
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  background: '#334155',
                  color: 'white',
                  border: '1px solid #475569',
                  fontSize: '13px',
                  fontWeight: 500,
                  cursor: 'pointer'
                }}
              >
                <option value="" disabled>Change Status...</option>
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="converted">Converted</option>
                <option value="lost">Lost</option>
              </select>

              {isAdmin && (
                <button
                  className="btn btn-sm"
                  onClick={handleBulkDelete}
                  disabled={bulkProcessing}
                  style={{
                    background: '#dc2626',
                    color: 'white',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '13px'
                  }}
                >
                  Delete ({selectedLeads.length})
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bulk Assign Modal */}
        <Modal
          isOpen={showBulkFreelancerModal}
          onClose={() => setShowBulkFreelancerModal(false)}
          title={`Assign ${selectedLeads.length} Lead(s) to Freelancer`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-muted)' }}>
              Selected leads will appear inside the chosen freelancer&apos;s isolated <strong>/freelancer</strong> panel (respecting contact masking &amp; NDA settings).
            </p>
            <select
              className="form-select"
              value={bulkFreelancerId}
              onChange={(e) => setBulkFreelancerId(e.target.value)}
            >
              <option value="">— Choose Freelancer —</option>
              {freelancersList.map((f) => (
                <option key={f._id} value={f._id}>
                  {f.name} ({f.referralCode}) — {f.status}
                </option>
              ))}
            </select>
            {freelancersList.length === 0 && (
              <small style={{ color: '#dc2626' }}>No freelancers found. Add one in Sales CRM → Freelancers first.</small>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setShowBulkFreelancerModal(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" disabled={!bulkFreelancerId || bulkProcessing} onClick={handleBulkAssignFreelancer}>
                {bulkProcessing ? 'Assigning...' : `Assign ${selectedLeads.length} Leads`}
              </button>
            </div>
          </div>
        </Modal>

        <Modal
          isOpen={showBulkAssignModal}
          onClose={() => setShowBulkAssignModal(false)}
          title={`Assign ${selectedLeads.length} Lead(s) to Sales Representative`}
        >
          <div style={{ padding: '8px 0' }}>
            <p style={{ fontSize: '14px', color: 'var(--text-secondary, #4b5563)', marginBottom: '16px' }}>
              Select a team member. Once assigned, these leads will strictly appear in their <strong>"My Leads"</strong> panel and will not be visible to other sales reps.
            </p>

            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--text-primary, #374151)', marginBottom: '6px' }}>
                Select Sales Representative:
              </label>
              <select
                value={bulkEmployeeId}
                onChange={(e) => setBulkEmployeeId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border, #d1d5db)',
                  fontSize: '14px',
                  fontWeight: 500,
                  background: 'var(--bg-input, #ffffff)',
                  color: 'var(--text-primary, #0f172a)',
                }}
              >
                <option value="">-- Choose Employee (e.g. Prasant) --</option>
                {owners.map((owner) => (
                  <option key={owner._id} value={owner._id}>
                    {owner.user?.name || owner.employeeId} ({owner.designation || 'Sales'}) - {owner.user?.email || owner.employeeId}
                  </option>
                ))}
              </select>
              {owners.length === 0 && (
                <span style={{ fontSize: '12px', color: '#dc2626', marginTop: '4px', display: 'block' }}>
                  No active sales employees found. Please check HRM &gt; Employees and ensure Department is set to "Sales".
                </span>
              )}
            </div>

            <div style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              borderRadius: '8px',
              padding: '12px',
              fontSize: '13px',
              color: '#1e40af',
              marginBottom: '20px'
            }}>
              <strong>🔒 Role-based Data Privacy:</strong> When you assign these {selectedLeads.length} leads, the employee receives an instant in-app notification and only they can make calls, schedule follow-ups, or edit these records.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowBulkAssignModal(false)}
                disabled={bulkProcessing}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleBulkAssign}
                disabled={!bulkEmployeeId || bulkProcessing}
                style={{ minWidth: '140px' }}
              >
                {bulkProcessing ? 'Assigning...' : `Assign ${selectedLeads.length} Leads`}
              </button>
            </div>
          </div>
        </Modal>

        <div className="lb-switch" role="group" aria-label="Lead view">
          <button type="button" aria-pressed={!board} onClick={() => setBoard(false)}><FiList />List</button>
          <button type="button" aria-pressed={board} onClick={() => { setSelectedLeads([]); setBoard(true); }}><FiGrid />Board</button>
          {board && <small>Stages and totals for this page</small>}
        </div>
        {initialLoading ? <Loader /> : (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '12px',
              padding: '8px 12px',
              background: '#f9fafb',
              borderRadius: '8px',
              border: '1px solid #e5e7eb',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ fontSize: '13px', color: '#4b5563' }}>
                Showing <strong>{leads.length > 0 ? (pagination.page - 1) * pagination.limit + 1 : 0}</strong> - <strong>{Math.min(pagination.page * pagination.limit, pagination.total || leads.length)}</strong> of <strong>{pagination.total || leads.length}</strong> leads
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#4b5563' }}>
                  <span>Rows per page:</span>
                  <select
                    value={pagination.limit}
                    onChange={(e) => setPagination(prev => ({ ...prev, page: 1, limit: Number(e.target.value) }))}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: '1px solid #d1d5db',
                      background: 'white',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                    <option value={200}>200</option>
                    <option value={500}>500</option>
                  </select>
                </div>
                {pagination.pages > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      className="btn btn-sm btn-secondary"
                      disabled={pagination.page <= 1}
                      onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                    >
                      Prev
                    </button>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: '#374151' }}>
                      Page {pagination.page} of {pagination.pages}
                    </span>
                    <button
                      className="btn btn-sm btn-secondary"
                      disabled={pagination.page >= pagination.pages}
                      onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </div>
            </div>

            {!loading && !leads.length && !loadError ? (
              <div className="workspace-empty" role="status">
                <FiUsers aria-hidden="true" />
                <h2>No leads found</h2>
                {debouncedSearch || getActiveCount(activeFilters) > 0 ? (
                  <>
                    <p>Try a different search or clear your filters.</p>
                    <button className="btn btn-outline" onClick={handleClearFilters}>Clear search and filters</button>
                  </>
                ) : (
                  <>
                    <p>Add a lead to start tracking conversations and follow-ups.</p>
                    <button className="btn btn-primary" onClick={() => navigate('/sales/leads/new')}><FiPlus /> Add lead</button>
                  </>
                )}
              </div>
            ) : board ? (
              <LeadKanban leads={leads} loading={loading} onUpdate={fetchLeads} schedule={setFollowUpTargetLead} />
            ) : (
              <div className="table-container-responsive">
                <LeadTable
                  leads={leads}
                  selectedLeads={selectedLeads}
                  onSelectLeads={setSelectedLeads}
                  onOpenDrawer={(lead) => setDrawerLead(lead)}
                  onConvertLead={(lead) => setConvertTargetLead(lead)}
                  onScheduleFollowUp={(lead) => setDrawerLead(lead)}
                  onDelete={handleDelete}
                  canDelete={isAdmin}
                  pagination={pagination}
                  onPageChange={(p) => setPagination(prev => ({ ...prev, page: p }))}
                  onLimitChange={(nextLimit) => setPagination(prev => ({ ...prev, limit: nextLimit, page: 1 }))}
                  loading={loading}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <LeadFollowUpDrawer
        isOpen={Boolean(drawerLead)}
        lead={drawerLead}
        onClose={() => setDrawerLead(null)}
        onLeadUpdated={(updated) => {
          setDrawerLead(updated);
          setLeads((prev) => prev.map((item) => (item._id === updated._id ? updated : item)));
        }}
        onConvertClick={(target) => {
          setDrawerLead(null);
          setConvertTargetLead(target);
        }}
      />

      {convertTargetLead && (
        <ConvertLeadModal
          lead={convertTargetLead}
          onClose={() => setConvertTargetLead(null)}
          onConvert={handleConvertFromList}
        />
      )}

      <ScheduleFollowUpModal
        isOpen={Boolean(followUpTargetLead)}
        onClose={() => setFollowUpTargetLead(null)}
        prefilledData={
          followUpTargetLead
            ? {
                type: 'lead',
                relatedId: followUpTargetLead._id,
                entity: followUpTargetLead,
                ...followUpTargetLead.suggestion,
                assignedTo: followUpTargetLead.assignedTo?._id || followUpTargetLead.assignedTo || '',
              }
            : {}
        }
        onSuccess={async () => {
          const targetName = followUpTargetLead?.name || 'Lead';
          setFollowUpTargetLead(null);
          setBulkFeedback({ type: 'success', message: `Follow-up scheduled for ${targetName}!` });
          setTimeout(() => setBulkFeedback(null), 4000);
          await fetchLeads(false);
        }}
      />

      <ImportLeadsModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onLeadsUpdated={() => fetchLeads(false)}
        onImportSuccess={() => {
          fetchLeads(false);
          setShowImportModal(false);
        }}
      />

      <MetaAdsModal
        isOpen={showMetaModal}
        onClose={() => setShowMetaModal(false)}
        onLeadCreated={() => fetchLeads(false)}
      />

      <JustdialSyncModal
        isOpen={showJustdialModal}
        onClose={() => setShowJustdialModal(false)}
        onLeadCreated={() => fetchLeads(false)}
        onOpenImport={() => setShowImportModal(true)}
      />

      <WhatsAppBroadcastModal
        isOpen={showWhatsAppBroadcastModal}
        onClose={() => setShowWhatsAppBroadcastModal(false)}
        selectedItems={leads.filter(l => selectedLeads.includes(l._id))}
        onSuccess={() => {
          fetchLeads(false);
          setSelectedLeads([]);
        }}
      />
    </div>
  );
};

export default LeadList;
