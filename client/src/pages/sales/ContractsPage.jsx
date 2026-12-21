import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiFileText, FiSend, FiShare2, FiTrash2, FiEdit, FiCheckCircle, FiCopy, FiExternalLink } from 'react-icons/fi';
import { enterpriseService } from '../../services/enterpriseService';
import { salesService } from '../../services/salesService';
import SalesFilterBar from '../../components/Sales/SalesFilterBar';
import Modal from '../../components/common/Modal';
import Loader from '../../components/common/Loader';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import '../../styles/employee/timesheets.css';

const STATUS_BADGE = {
  draft: { bg: '#f1f5f9', color: '#475569' },
  sent: { bg: '#fef3c7', color: '#b45309' },
  signed: { bg: '#dcfce7', color: '#15803d' },
  declined: { bg: '#fee2e2', color: '#b91c1c' },
  expired: { bg: '#fee2e2', color: '#991b1b' },
};

const ContractsPage = () => {
  const [contracts, setContracts] = useState([]);
  const [summary, setSummary] = useState({ total: 0, draft: 0, sent: 0, signed: 0, totalValue: 0 });
  const [templates, setTemplates] = useState({});
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '', type: '' });

  const [modal, setModal] = useState({ open: false, editing: null });
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    type: 'service_agreement',
    client: '',
    customClientName: '',
    customClientEmail: '',
    value: '',
    currency: 'INR',
    billingCycle: 'one_time',
    autoRenew: false,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    content: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await enterpriseService.getContracts(filters);
      if (res.data?.success) {
        setContracts(res.data.data || []);
        if (res.data.summary) setSummary(res.data.summary);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load contracts.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    enterpriseService.getContractTemplates().then((r) => setTemplates(r.data?.data || {})).catch(() => {});
    salesService.getClients({ limit: 200 }).then((r) => setClients(r.data?.data || [])).catch(() => {});
  }, []);

  const applyTemplate = (type) => {
    const raw = templates[type] || '';
    const clientObj = clients.find((c) => c._id === form.client);
    const filled = raw
      .replace(/\{clientName\}/g, clientObj?.company || clientObj?.name || form.customClientName || '[Client Name]')
      .replace(/\{companyName\}/g, 'Our Company')
      .replace(/\{value\}/g, formatCurrency(Number(form.value) || 0, form.currency))
      .replace(/\{date\}/g, formatDate(form.startDate || new Date()));
    setForm((p) => ({ ...p, type, content: filled }));
  };

  const openCreate = () => {
    setForm({
      title: '',
      type: 'service_agreement',
      client: '',
      customClientName: '',
      customClientEmail: '',
      value: '',
      currency: 'INR',
      billingCycle: 'one_time',
      autoRenew: false,
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      content: templates.service_agreement || '',
    });
    setModal({ open: true, editing: null });
  };

  const openEdit = (c) => {
    setForm({
      title: c.title || '',
      type: c.type || 'service_agreement',
      client: c.client?._id || c.client || '',
      customClientName: c.customClientName || '',
      customClientEmail: c.customClientEmail || '',
      value: c.value ?? '',
      currency: c.currency || 'INR',
      billingCycle: c.billingCycle || 'one_time',
      autoRenew: Boolean(c.autoRenew),
      startDate: c.startDate ? String(c.startDate).slice(0, 10) : '',
      endDate: c.endDate ? String(c.endDate).slice(0, 10) : '',
      content: c.content || '',
    });
    setModal({ open: true, editing: c });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    try {
      setSaving(true);
      const payload = { ...form, value: Number(form.value) || 0 };
      if (modal.editing?._id) {
        await enterpriseService.updateContract(modal.editing._id, payload);
        toast.success('Contract updated!');
      } else {
        await enterpriseService.createContract(payload);
        toast.success('Contract created!');
      }
      setModal({ open: false, editing: null });
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save contract.');
    } finally {
      setSaving(false);
    }
  };

  const handleShare = async (c, sendEmail = false) => {
    try {
      const res = await enterpriseService.shareContract(c._id, { sendEmail });
      const fullUrl = `${window.location.origin}${res.data.sharePath}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
      } catch {
        // clipboard fallback ignored
      }
      toast.success(sendEmail && !res.data.emailSent ? 'Link copied! Email SMTP unavailable.' : `${res.data.message} Link copied.`);
      await loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to share contract.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this contract?')) return;
    try {
      await enterpriseService.deleteContract(id);
      toast.success('Contract deleted.');
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete contract.');
    }
  };

  return (
    <div className="timesheets-list-page">
      <div className="timesheets-page-header">
        <div className="header-title-group">
          <h1 className="page-title">Contracts &amp; e-Sign</h1>
          <p className="page-subtitle">Create Service Agreements, NDAs, AMCs &amp; Retainers with digital client signature links</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={openCreate}><FiPlus /> New Contract</button>
        </div>
      </div>

      <div className="workspace-metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '20px' }}>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>TOTAL CONTRACTS</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#111827' }}>{summary.total}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>AWAITING SIGNATURE</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#d97706' }}>{summary.sent}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>SIGNED</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#059669' }}>{summary.signed}</div>
        </div>
        <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: '14px', padding: '18px 22px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 700 }}>CONTRACT VALUE</div>
          <div style={{ fontSize: '24px', fontWeight: 800, color: '#1d4ed8' }}>{formatCurrency(summary.totalValue || 0)}</div>
        </div>
      </div>

      <SalesFilterBar
        searchValue={filters.search}
        onSearchChange={(val) => setFilters((p) => ({ ...p, search: val }))}
        searchPlaceholder="Search contract title, number, client..."
        quickFilters={[
          { id: 'all', label: 'All', count: summary.total, active: !filters.status, onClick: () => setFilters((p) => ({ ...p, status: '' })) },
          { id: 'draft', label: 'Draft', count: summary.draft, active: filters.status === 'draft', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'draft' ? '' : 'draft' })) },
          { id: 'sent', label: 'Sent', tone: 'warning', count: summary.sent, active: filters.status === 'sent', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'sent' ? '' : 'sent' })) },
          { id: 'signed', label: 'Signed', tone: 'success', count: summary.signed, active: filters.status === 'signed', onClick: () => setFilters((p) => ({ ...p, status: p.status === 'signed' ? '' : 'signed' })) },
        ]}
        filters={[
          {
            key: 'type',
            label: 'Type',
            value: filters.type,
            onChange: (val) => setFilters((p) => ({ ...p, type: val })),
            options: [
              { value: '', label: 'All Types' },
              { value: 'service_agreement', label: 'Service Agreement' },
              { value: 'nda', label: 'NDA' },
              { value: 'amc', label: 'AMC' },
              { value: 'retainer', label: 'Retainer' },
              { value: 'msa', label: 'MSA' },
            ],
          },
        ]}
        activeChips={[
          ...(filters.search ? [{ key: 's', label: 'Search', value: filters.search, onRemove: () => setFilters((p) => ({ ...p, search: '' })) }] : []),
          ...(filters.status ? [{ key: 'st', label: 'Status', value: filters.status, onRemove: () => setFilters((p) => ({ ...p, status: '' })) }] : []),
          ...(filters.type ? [{ key: 't', label: 'Type', value: filters.type, onRemove: () => setFilters((p) => ({ ...p, type: '' })) }] : []),
        ]}
        onClearAll={() => setFilters({ search: '', status: '', type: '' })}
        totalCount={contracts.length}
        resultLabel="contracts"
      />

      {loading ? <Loader /> : (
        <div className="table-container-responsive">
          <table className="table">
            <thead>
              <tr>
                <th>Contract #</th>
                <th>Title &amp; Type</th>
                <th>Client</th>
                <th>Value</th>
                <th>Status</th>
                <th>Signature</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {contracts.length ? contracts.map((c) => {
                const badge = STATUS_BADGE[c.status] || STATUS_BADGE.draft;
                return (
                  <tr key={c._id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{c.contractNumber}</td>
                    <td>
                      <strong>{c.title}</strong>
                      <div style={{ fontSize: '11.5px', textTransform: 'uppercase', color: '#4f46e5', fontWeight: 700 }}>{String(c.type || '').replace(/_/g, ' ')}</div>
                    </td>
                    <td>{c.client?.company || c.client?.name || c.customClientName || '—'}</td>
                    <td style={{ fontWeight: 700 }}>{formatCurrency(c.value || 0, c.currency || 'INR')}</td>
                    <td><span style={{ padding: '4px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: 700, textTransform: 'capitalize', background: badge.bg, color: badge.color }}>{c.status}</span></td>
                    <td style={{ fontSize: '12px' }}>
                      {c.clientSignature?.signedByName ? (
                        <span style={{ color: '#059669', fontWeight: 700 }}><FiCheckCircle /> {c.clientSignature.signedByName}</span>
                      ) : 'Pending'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-sm btn-primary" onClick={() => handleShare(c, false)} title="Generate & Copy e-Sign Link"><FiShare2 /></button>
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleShare(c, true)} title="Email e-Sign Link"><FiSend /></button>
                        {c.publicToken && (
                          <>
                            <button type="button" className="btn btn-sm btn-secondary" title="Copy link" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/contract/${c.publicToken}`); toast.success('Link copied!'); }}><FiCopy /></button>
                            <a href={`/contract/${c.publicToken}`} target="_blank" rel="noreferrer" className="btn btn-sm btn-secondary" title="Preview public agreement"><FiExternalLink /></a>
                          </>
                        )}
                        <button type="button" className="btn btn-sm btn-secondary" onClick={() => openEdit(c)} title="Edit"><FiEdit /></button>
                        <button type="button" className="btn btn-sm" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }} onClick={() => handleDelete(c._id)} title="Delete"><FiTrash2 /></button>
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="7" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>No contracts yet. Click &quot;New Contract&quot; to create one from ready templates.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal isOpen={modal.open} onClose={() => setModal({ open: false, editing: null })} title={modal.editing ? 'Edit Contract' : 'Create Contract / Agreement'}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <input className="form-input" required placeholder="Agreement title (e.g. Annual AMC Contract)" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <select className="form-select" value={form.type} onChange={(e) => applyTemplate(e.target.value)}>
              <option value="service_agreement">Service Agreement</option>
              <option value="nda">NDA</option>
              <option value="amc">AMC</option>
              <option value="retainer">Monthly Retainer</option>
              <option value="msa">MSA</option>
            </select>
            <select className="form-select" value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })}>
              <option value="">— Custom / Select Client —</option>
              {clients.map((c) => <option key={c._id} value={c._id}>{c.company || c.name}</option>)}
            </select>
          </div>
          {!form.client && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <input className="form-input" placeholder="Client Name" value={form.customClientName} onChange={(e) => setForm({ ...form, customClientName: e.target.value })} />
              <input className="form-input" type="email" placeholder="Client Email" value={form.customClientEmail} onChange={(e) => setForm({ ...form, customClientEmail: e.target.value })} />
            </div>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
            <input className="form-input" type="number" min="0" placeholder="Value" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
            <input className="form-input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            <input className="form-input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <label style={{ fontSize: '12px', fontWeight: 700 }}><FiFileText /> Agreement Clauses</label>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => applyTemplate(form.type)}>Load Template</button>
          </div>
          <textarea className="form-textarea" rows={8} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setModal({ open: false, editing: null })}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Contract'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ContractsPage;
