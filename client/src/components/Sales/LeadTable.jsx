import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FiEye,
  FiEdit,
  FiTrash2,
  FiMail,
  FiPhone,
  FiCalendar,
  FiDollarSign,
  FiMessageSquare,
  FiClock,
  FiArrowRight,
  FiUserCheck,
  FiBriefcase,
} from 'react-icons/fi';
import dayjs from 'dayjs';
import { formatCurrency, formatDate, formatTime12h } from '../../utils/format';
import Modal from '../common/Modal';
import '../../styles/employee/employees.css';

const getLeadFollowUpBadge = (dateVal, timeVal, status) => {
  if (!dateVal) return null;
  if (['converted', 'lost'].includes(status)) return null;
  const dateStr = dayjs(dateVal).format('YYYY-MM-DD');
  const todayStr = dayjs().format('YYYY-MM-DD');
  const tomorrowStr = dayjs().add(1, 'day').format('YYYY-MM-DD');
  const niceTime = formatTime12h(timeVal);
  const timeSuffix = niceTime ? ` • ${niceTime}` : '';
  if (dateStr < todayStr) {
    const daysLate = Math.max(1, dayjs(todayStr).diff(dayjs(dateStr), 'day'));
    return { text: `Overdue ${daysLate}d • ${dayjs(dateVal).format('DD MMM')}${timeSuffix}`, bg: '#fef2f2', color: '#dc2626', border: '#fecaca' };
  }
  if (dateStr === todayStr) {
    return { text: `Today${timeSuffix}`, bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
  }
  if (dateStr === tomorrowStr) {
    return { text: `Tomorrow${timeSuffix}`, bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
  }
  return { text: `${dayjs(dateVal).format('DD MMM')}${timeSuffix}`, bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' };
};

const getLatestRemarkInfo = (lead) => {
  const notes = Array.isArray(lead?.notes) ? lead.notes : [];
  const latestNote = notes.length > 0 ? notes[notes.length - 1] : null;
  if (lead?.lastRemark?.content) {
    return {
      text: lead.lastRemark.content,
      author: lead.lastRemark.addedBy?.name || lead.lastRemark.addedByName || latestNote?.addedByEmployeeName || '',
      addedAt: lead.lastRemark.addedAt || latestNote?.addedAt || null,
      nextDate: lead.lastRemark.nextFollowUpDate || latestNote?.nextFollowUpDate || null,
      nextTime: lead.lastRemark.nextFollowUpTime || latestNote?.nextFollowUpTime || '',
      count: notes.length || 1,
    };
  }
  if (!latestNote) return null;
  return {
    text: latestNote.content || '',
    author: latestNote.addedBy?.name || latestNote.addedByEmployeeName || '',
    addedAt: latestNote.addedAt || null,
    nextDate: latestNote.nextFollowUpDate || null,
    nextTime: latestNote.nextFollowUpTime || '',
    count: notes.length,
  };
};

const getInitials = (name) => {
  if (!name) return '?';
  return name
    .split(' ')
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

const LeadTable = ({
  leads,
  onDelete,
  onScheduleFollowUp,
  onOpenDrawer,
  onConvertLead,
  canDelete = true,
  pagination,
  onPageChange,
  selectedLeads = [],
  onSelectLeads,
}) => {
  const navigate = useNavigate();
  const [deleteModal, setDeleteModal] = useState({ open: false, lead: null });

  const openSlideDrawer = (lead) => {
    if (onOpenDrawer) onOpenDrawer(lead);
    else if (onScheduleFollowUp) onScheduleFollowUp(lead);
    else navigate(`/sales/leads/${lead._id}`);
  };

  const allVisibleSelected = leads.length > 0 && leads.every((l) => selectedLeads.includes(l._id));
  const someVisibleSelected = leads.some((l) => selectedLeads.includes(l._id)) && !allVisibleSelected;

  const handleSelectAll = (e) => {
    if (!onSelectLeads) return;
    if (e.target.checked) {
      const newIds = Array.from(new Set([...selectedLeads, ...leads.map((l) => l._id)]));
      onSelectLeads(newIds);
    } else {
      const visibleIds = new Set(leads.map((l) => l._id));
      onSelectLeads(selectedLeads.filter((id) => !visibleIds.has(id)));
    }
  };

  const handleToggleSelect = (leadId, e) => {
    if (e) e.stopPropagation();
    if (!onSelectLeads) return;
    if (selectedLeads.includes(leadId)) {
      onSelectLeads(selectedLeads.filter((id) => id !== leadId));
    } else {
      onSelectLeads([...selectedLeads, leadId]);
    }
  };

  const getOwnerName = (lead) => {
    const assignedTo = lead?.assignedTo;
    return assignedTo?.user?.name || assignedTo?.employeeId || 'Unassigned';
  };

  const handleDelete = (lead) => {
    setDeleteModal({ open: true, lead });
  };

  const confirmDelete = async () => {
    if (!deleteModal.lead) return;
    const ok = await onDelete(deleteModal.lead._id);
    if (ok !== false) {
      setDeleteModal({ open: false, lead: null });
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'new': return '#3b82f6';
      case 'contacted': return '#f59e0b';
      case 'qualified': return '#8b5cf6';
      case 'converted': return '#10b981';
      case 'lost': return '#ef4444';
      default: return '#6b7280';
    }
  };

  const getSourceColor = (source) => {
    switch (source) {
      case 'website': return '#3b82f6';
      case 'referral': return '#10b981';
      case 'social-media': return '#8b5cf6';
      case 'campaign': return '#f59e0b';
      case 'meta': return '#0866ff';
      case 'justdial': return '#d97706';
      case 'indiamart': return '#2563eb';
      case 'tradeindia': return '#7c3aed';
      case 'webhook': return '#0d9488';
      case 'api': return '#475569';
      default: return '#6b7280';
    }
  };

  const formatSourceLabel = (source) => {
    switch (source) {
      case 'meta': return 'Meta Ads';
      case 'justdial': return 'Justdial';
      case 'indiamart': return 'IndiaMART';
      case 'tradeindia': return 'TradeIndia';
      case 'webhook': return 'Webhook';
      case 'api': return 'API';
      default: return source || 'N/A';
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
            <th>Lead Name</th>
            <th>Service / Project</th>
            <th>Contact Info</th>
            <th>Source</th>
            <th>Status</th>
            <th>Budget / Value</th>
            <th>Owner</th>
            <th>Follow-up &amp; Latest Remark</th>
            <th>Created</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {leads.length > 0 ? (
            leads.map((lead) => {
              const followUpBadge = getLeadFollowUpBadge(lead.followUpDate, lead.followUpTime, lead.status);
              const remarkInfo = getLatestRemarkInfo(lead);
              const clientId = lead.convertedToClient?._id || lead.convertedToClient;
              const dealId = lead.convertedToDeal?._id || lead.convertedToDeal;
              const isConverted = lead.status === 'converted' || Boolean(clientId || dealId);

              return (
                <tr
                  key={lead._id}
                  onClick={() => openSlideDrawer(lead)}
                  style={{
                    backgroundColor: selectedLeads.includes(lead._id) ? 'rgba(59, 130, 246, 0.08)' : undefined,
                    transition: 'background-color 0.15s ease',
                    cursor: 'pointer',
                  }}
                >
                  <td style={{ width: '40px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedLeads.includes(lead._id)}
                      onChange={(e) => handleToggleSelect(lead._id, e)}
                      style={{ cursor: 'pointer', width: '16px', height: '16px', accentColor: '#3b82f6' }}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div className="employee-avatar-table">
                        {lead.avatar ? (
                          <img src={lead.avatar} alt={lead.name || 'Lead'} />
                        ) : (
                          <span>{getInitials(lead.name)}</span>
                        )}
                      </div>
                      <div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openSlideDrawer(lead);
                          }}
                          title="Open quick follow-up & remark drawer"
                          style={{
                            border: 'none',
                            background: 'transparent',
                            padding: 0,
                            font: 'inherit',
                            fontWeight: '600',
                            color: 'var(--text-main)',
                            cursor: 'pointer',
                            textAlign: 'left',
                          }}
                        >
                          {lead.name || 'N/A'}
                        </button>
                        {(clientId || dealId) && (
                          <div style={{ display: 'flex', gap: '4px', marginTop: '4px', flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
                            {clientId && (
                              <button
                                type="button"
                                onClick={() => navigate(`/sales/clients/${clientId}`)}
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: '999px',
                                  border: '1px solid #6ee7b7',
                                  background: '#ecfdf5',
                                  color: '#047857',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  cursor: 'pointer',
                                }}
                              >
                                <FiUserCheck size={10} /> Client
                              </button>
                            )}
                            {dealId && (
                              <button
                                type="button"
                                onClick={() => navigate(`/sales/deals/${dealId}`)}
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  padding: '1px 6px',
                                  borderRadius: '999px',
                                  border: '1px solid #93c5fd',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  cursor: 'pointer',
                                }}
                              >
                                <FiBriefcase size={10} /> Deal
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ minWidth: '175px', maxWidth: '230px' }}>
                    {(lead.service || lead.timeline || lead.projectDetails) ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {lead.service && (
                          <span
                            style={{
                              alignSelf: 'flex-start',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              background: '#eef2ff',
                              color: '#3730a3',
                              border: '1px solid #c7d2fe',
                            }}
                          >
                            {lead.service}
                          </span>
                        )}
                        {lead.timeline && (
                          <span
                            style={{
                              alignSelf: 'flex-start',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              padding: '1px 7px',
                              borderRadius: '999px',
                              background: /immediate|urgent/i.test(lead.timeline) ? '#fef2f2' : '#fffbeb',
                              color: /immediate|urgent/i.test(lead.timeline) ? '#dc2626' : '#b45309',
                              border: `1px solid ${/immediate|urgent/i.test(lead.timeline) ? '#fecaca' : '#fde68a'}`,
                            }}
                          >
                            {lead.timeline}
                          </span>
                        )}
                        {lead.projectDetails && (
                          <span
                            style={{
                              fontSize: '11.5px',
                              color: 'var(--text-muted)',
                              display: '-webkit-box',
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: 'vertical',
                              overflow: 'hidden',
                            }}
                            title={lead.projectDetails}
                          >
                            {lead.projectDetails}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span>{lead.company || 'N/A'}</span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
                      {lead.phone && !['true', 'false', 'null', 'undefined'].includes(String(lead.phone).toLowerCase()) && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <FiPhone size={12} />
                          <span>{lead.phone}</span>
                        </div>
                      )}
                      {lead.email && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FiMail size={12} />
                          <span>{lead.email}</span>
                        </div>
                      )}
                      {!lead.phone && !lead.email && 'N/A'}
                    </div>
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: getSourceColor(lead.source) + '20',
                        color: getSourceColor(lead.source),
                        border: `1px solid ${getSourceColor(lead.source)}40`,
                        padding: '4px 12px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '600',
                        textTransform: 'capitalize',
                      }}
                    >
                      {formatSourceLabel(lead.source)}
                    </span>
                    {lead.source === 'meta' && (lead.metaAttribution?.campaignName || lead.metaAttribution?.adName || lead.metaAttribution?.platform) && (
                      <div
                        style={{
                          fontSize: '10.5px',
                          marginTop: '4px',
                          color: '#0866ff',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: '135px',
                        }}
                        title={lead.metaAttribution.campaignName || lead.metaAttribution.adName || lead.metaAttribution.platform}
                      >
                        {lead.metaAttribution.campaignName || lead.metaAttribution.adName || lead.metaAttribution.platform}
                      </div>
                    )}
                    {lead.source === 'campaign' && lead.campaign && (
                      <div style={{ fontSize: '10px', marginTop: '4px', color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }} title={lead.campaign.name || ''}>
                        {lead.campaign.name}
                      </div>
                    )}
                  </td>
                  <td>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: getStatusColor(lead.status) + '20',
                        color: getStatusColor(lead.status),
                        border: `1px solid ${getStatusColor(lead.status)}40`,
                        padding: '4px 12px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '500',
                        textTransform: 'capitalize',
                      }}
                    >
                      {lead.status || 'N/A'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      {lead.budgetRange ? (
                        <span style={{ fontWeight: 700, fontSize: '12.5px', color: 'var(--text-main)' }}>
                          {lead.budgetRange}
                        </span>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <FiDollarSign size={14} style={{ color: 'var(--text-muted)' }} />
                          <span style={{ fontWeight: '600', color: 'var(--text-main)' }}>
                            {formatCurrency(lead.value || 0, lead.currency || 'INR')}
                          </span>
                        </div>
                      )}
                      {lead.budgetRange && lead.value > 0 && (
                        <span style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                          Est. {formatCurrency(lead.value, lead.currency || 'INR')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-main)' }}>
                      {getOwnerName(lead)}
                    </span>
                  </td>
                  <td style={{ minWidth: '210px', maxWidth: '280px' }} onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      {followUpBadge ? (
                        <button
                          type="button"
                          onClick={() => openSlideDrawer(lead)}
                          title="Slide open follow-up & remark drawer"
                          style={{
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            fontWeight: 700,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: followUpBadge.bg,
                            color: followUpBadge.color,
                            border: `1px solid ${followUpBadge.border}`,
                            cursor: 'pointer',
                          }}
                        >
                          <FiClock size={10} /> {followUpBadge.text}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openSlideDrawer(lead)}
                          style={{
                            alignSelf: 'flex-start',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11px',
                            fontWeight: 600,
                            padding: '3px 9px',
                            borderRadius: '999px',
                            background: 'rgba(37, 99, 235, 0.08)',
                            color: '#2563eb',
                            border: '1px dashed #93c5fd',
                            cursor: 'pointer',
                          }}
                        >
                          <FiCalendar size={10} /> + Follow-up / Remark
                        </button>
                      )}
                      {remarkInfo?.text && (
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'var(--text-muted)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                          }}
                          title={`${remarkInfo.text}${remarkInfo.author ? ` — by ${remarkInfo.author}` : ''}${remarkInfo.addedAt ? ` (${dayjs(remarkInfo.addedAt).format('DD MMM YYYY, hh:mm A')})` : ''}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '4px' }}>
                            <FiMessageSquare size={11} style={{ marginTop: '3px', flexShrink: 0 }} />
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                maxWidth: '230px',
                              }}
                            >
                              {remarkInfo.text}
                            </span>
                          </div>
                          {(remarkInfo.author || remarkInfo.addedAt) && (
                            <div style={{ fontSize: '10.5px', opacity: 0.78, paddingLeft: '15px' }}>
                              {remarkInfo.author ? `by ${remarkInfo.author}` : 'Logged'}
                              {remarkInfo.addedAt ? ` • ${dayjs(remarkInfo.addedAt).format('DD MMM, hh:mm A')}` : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    {lead.createdAt ? (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
                        <FiCalendar size={14} />
                        {formatDate(lead.createdAt)}
                      </div>
                    ) : 'N/A'}
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => openSlideDrawer(lead)}
                        title="Slide open follow-up & remarks"
                        style={{ background: '#eff6ff', color: '#2563eb', border: '1px solid #bfdbfe' }}
                      >
                        <FiClock />
                      </button>
                      {!isConverted && lead.status !== 'lost' && onConvertLead && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onConvertLead(lead)}
                          title="Convert Lead to Client / Deal"
                          style={{ background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0' }}
                        >
                          <FiArrowRight />
                        </button>
                      )}
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => navigate(`/sales/leads/${lead._id}`)}
                        title="Open full Lead Details"
                      >
                        <FiEye />
                      </button>
                      <button
                        className="btn btn-sm btn-secondary"
                        onClick={() => navigate(`/sales/leads/${lead._id}/edit`)}
                        title="Edit"
                      >
                        <FiEdit />
                      </button>
                      {canDelete && (
                        <button
                          className="btn btn-sm"
                          style={{ background: '#fee2e2', color: '#ef4444', border: '1px solid #fecaca' }}
                          onClick={() => handleDelete(lead)}
                          title="Delete"
                        >
                          <FiTrash2 />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan="11" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                No leads found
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

      <Modal isOpen={deleteModal.open} onClose={() => setDeleteModal({ open: false, lead: null })} title="Delete Lead">
        <p>Are you sure you want to delete this lead?</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px' }}>
          <button className="btn btn-secondary" onClick={() => setDeleteModal({ open: false, lead: null })}>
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

export default LeadTable;
