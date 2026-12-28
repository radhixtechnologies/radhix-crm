import { useCallback, useEffect, useState } from 'react';
import { FiSliders, FiPlus, FiRefreshCw, FiTrash2, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const ENTITIES = ['lead', 'deal', 'client', 'ticket'];

export default function CustomFieldsPage() {
  const [fields, setFields] = useState([]);
  const [filterEntity, setFilterEntity] = useState('all');
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ entityType: 'lead', label: '', fieldType: 'text', options: '', placeholder: '', required: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/custom-fields', { params: filterEntity !== 'all' ? { entityType: filterEntity } : {} });
      setFields(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load custom fields.');
    } finally {
      setLoading(false);
    }
  }, [filterEntity]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/custom-fields', form);
      toast.success(res.data?.message || 'Custom field added!');
      setOpen(false);
      setForm({ entityType: 'lead', label: '', fieldType: 'text', options: '', placeholder: '', required: false });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create custom field.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiSliders /> No-Code Custom Fields Engine</h1>
          <p className="pro-hero-sub">Tailor Leads, Deals, Clients &amp; Tickets with industry-specific fields (no developer required).</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setOpen(true)}><FiPlus /> Add Custom Field</button>
        </div>
      </div>

      <div className="pro-tabs">
        {['all', ...ENTITIES].map((ent) => (
          <button key={ent} type="button" className={`pro-tab ${filterEntity === ent ? 'active' : ''}`} onClick={() => setFilterEntity(ent)}>
            {ent.toUpperCase()}
          </button>
        ))}
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading custom fields...</div>
        ) : fields.length === 0 ? (
          <div className="pro-empty">No custom fields defined yet. Add fields like &quot;Plot Size&quot;, &quot;Loan Status&quot;, or &quot;Batch Timing&quot;.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead><tr><th>Label</th><th>Key</th><th>Module</th><th>Type</th><th>Options</th><th>Required</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {fields.map((f) => (
                  <tr key={f._id}>
                    <td><strong>{f.label}</strong></td>
                    <td><code>{f.key}</code></td>
                    <td><span className="pro-badge indigo">{f.entityType}</span></td>
                    <td>{f.fieldType}</td>
                    <td>{(f.options || []).join(', ') || '—'}</td>
                    <td>{f.required ? 'Yes' : 'No'}</td>
                    <td><span className={`pro-badge ${f.isActive ? 'green' : 'slate'}`}>{f.isActive ? 'active' : 'off'}</span></td>
                    <td>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={async () => { try { await api.patch(`/custom-fields/${f._id}/toggle`); toast.success('Field status updated'); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Update failed.'); } }}>
                          {f.isActive ? 'Disable' : 'Enable'}
                        </button>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={async () => { if (!window.confirm(`Delete field "${f.label}"?`)) return; try { await api.delete(`/custom-fields/${f._id}`); toast.success(`Deleted "${f.label}"`); load(); } catch (err) { toast.error(err?.response?.data?.message || 'Delete failed.'); } }}>
                          <FiTrash2 />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {open && (
        <div className="pro-modal-backdrop" onClick={() => setOpen(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleCreate}>
            <div className="pro-modal-head"><h3>Add Custom Field</h3><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setOpen(false)}><FiX /></button></div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label className="pro-field">Module
                <select className="pro-select" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
                  {ENTITIES.map((ent) => <option key={ent} value={ent}>{ent.toUpperCase()}</option>)}
                </select>
              </label>
              <label className="pro-field">Field Label *<input className="pro-input" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="e.g. Plot Size (Sq Ft)" /></label>
              <label className="pro-field">Field Type
                <select className="pro-select" value={form.fieldType} onChange={(e) => setForm({ ...form, fieldType: e.target.value })}>
                  <option value="text">Text</option>
                  <option value="number">Number</option>
                  <option value="date">Date</option>
                  <option value="select">Dropdown Select</option>
                  <option value="checkbox">Checkbox</option>
                </select>
              </label>
              {form.fieldType === 'select' && (
                <label className="pro-field">Dropdown Options (comma-separated) *
                  <input className="pro-input" required value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder="East Facing, West Facing, Corner" />
                </label>
              )}
              <label className="pro-field">Placeholder<input className="pro-input" value={form.placeholder} onChange={(e) => setForm({ ...form, placeholder: e.target.value })} /></label>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                <input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} /> Required field
              </label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Create Field</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
