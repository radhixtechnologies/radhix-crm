import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiRefreshCw, FiShield, FiTrash2, FiX, FiArrowRight } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const ENTITY_OPTIONS = [
  { value: 'expense', label: 'Expense Claim' },
  { value: 'purchase_order', label: 'Purchase Order' },
  { value: 'discount', label: 'Sales Discount' },
  { value: 'leave', label: 'Employee Leave' },
  { value: 'payout', label: 'Freelancer / Vendor Payout' },
];

const ROLE_OPTIONS = [
  { value: 'sales_manager', label: 'Sales Manager' },
  { value: 'hrm_admin', label: 'HR Admin' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'operations_manager', label: 'Operations Manager' },
  { value: 'admin', label: 'Workspace Admin' },
  { value: 'super_admin', label: 'Super Admin' },
];

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function ApprovalRulesPage() {
  const [rules, setRules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    entityType: 'expense',
    minAmount: 0,
    levels: [{ roleSlug: 'finance_manager', label: 'Level 1 Review' }],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/approval-rules');
      setRules(res.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load approval rules.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const addLevel = () => {
    setForm((prev) => ({
      ...prev,
      levels: [...prev.levels, { roleSlug: 'admin', label: `Level ${prev.levels.length + 1} Approval` }],
    }));
  };

  const updateLevel = (idx, key, val) => {
    setForm((prev) => ({
      ...prev,
      levels: prev.levels.map((l, i) => (i === idx ? { ...l, [key]: val } : l)),
    }));
  };

  const removeLevel = (idx) => {
    setForm((prev) => ({
      ...prev,
      levels: prev.levels.length > 1 ? prev.levels.filter((_, i) => i !== idx) : prev.levels,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Approval rule name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/approval-rules', { ...form, minAmount: Number(form.minAmount) || 0 });
      toast.success(res.data?.message || 'Approval rule created!');
      setShowModal(false);
      setForm({ name: '', entityType: 'expense', minAmount: 0, levels: [{ roleSlug: 'finance_manager', label: 'Level 1 Review' }] });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save approval rule.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rule) => {
    if (!window.confirm(`Delete approval rule "${rule.name}"?`)) return;
    try {
      const res = await api.delete(`/approval-rules/${rule._id}`);
      toast.success(res.data?.message || 'Approval rule deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete rule.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Multi-Level Approval Workflows</h1>
          <p className="pro-hero-sub">Configure sequential sign-off chains for Expenses, Purchase Orders, Discounts, Leaves &amp; Payouts.</p>
        </div>
        <div className="pro-hero-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowModal(true)}><FiPlus /> New Approval Rule</button>
        </div>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading approval chains...</div>
      ) : rules.length === 0 ? (
        <div className="pro-card pro-empty">
          <FiShield size={28} style={{ opacity: 0.45, marginBottom: 8 }} />
          <div>No multi-level approval rules configured yet.</div>
          <button type="button" className="pro-btn pro-btn-primary" style={{ marginTop: 12 }} onClick={() => setShowModal(true)}>
            <FiPlus /> Create First Rule
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          {rules.map((r) => (
            <div key={r._id} className="pro-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 16 }}>{r.name}</h3>
                  <div style={{ display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
                    <span className="pro-badge pro-badge-info">
                      {ENTITY_OPTIONS.find((o) => o.value === r.entityType)?.label || r.entityType}
                    </span>
                    <span className="pro-badge pro-badge-warning">Threshold: {inr(r.minAmount)}+</span>
                  </div>
                </div>
                <button type="button" className="pro-btn pro-btn-ghost" aria-label={`Delete ${r.name}`} onClick={() => handleDelete(r)}>
                  <FiTrash2 />
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                {(r.levels || []).map((lvl, idx) => (
                  <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ padding: '6px 10px', borderRadius: 10, border: '1px solid rgba(99,102,241,0.35)', background: 'rgba(99,102,241,0.08)', fontSize: 12 }}>
                      <strong>L{lvl.order || idx + 1}:</strong> {lvl.label} <span style={{ opacity: 0.72 }}>({lvl.roleSlug})</span>
                    </div>
                    {idx < r.levels.length - 1 && <FiArrowRight style={{ opacity: 0.55 }} />}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="pro-modal-backdrop" onClick={() => setShowModal(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Create Multi-Level Approval Chain</h3>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowModal(false)}><FiX /></button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label>Rule Name *<input className="pro-input" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. High-Value PO Approval" /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>Entity Type
                  <select className="pro-input" value={form.entityType} onChange={(e) => setForm({ ...form, entityType: e.target.value })}>
                    {ENTITY_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label>Minimum Amount (₹)<input className="pro-input" type="number" min="0" value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></label>
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong style={{ fontSize: 13 }}>Approval Steps</strong>
                  <button type="button" className="pro-btn pro-btn-ghost" onClick={addLevel}><FiPlus /> Add Step</button>
                </div>
                <div style={{ display: 'grid', gap: 8 }}>
                  {form.levels.map((lvl, idx) => (
                    <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 8, alignItems: 'center' }}>
                      <input className="pro-input" value={lvl.label} onChange={(e) => updateLevel(idx, 'label', e.target.value)} placeholder={`Level ${idx + 1} label`} />
                      <select className="pro-input" value={lvl.roleSlug} onChange={(e) => updateLevel(idx, 'roleSlug', e.target.value)}>
                        {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                      </select>
                      <button type="button" className="pro-btn pro-btn-ghost" disabled={form.levels.length === 1} onClick={() => removeLevel(idx)}>
                        <FiTrash2 />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowModal(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save Rule'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
