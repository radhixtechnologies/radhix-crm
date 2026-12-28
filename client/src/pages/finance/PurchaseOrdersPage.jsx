import { useCallback, useEffect, useState } from 'react';
import { FiPlus, FiRefreshCw, FiTrash2, FiArrowRightCircle, FiSearch, FiShare2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import Modal from '../../components/common/Modal';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState({ count: 0, openCount: 0, totalValue: 0, approvedValue: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    vendorName: '',
    vendorEmail: '',
    vendorPhone: '',
    vendorGstin: '',
    expectedDate: '',
    notes: '',
    items: [{ name: '', quantity: 1, rate: 0, taxRate: 18 }],
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/finance/purchase-orders', {
        params: { search: search.trim() || undefined, status: statusFilter || undefined },
      });
      setOrders(res.data?.data || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load purchase orders.');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const t = setTimeout(load, search ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.vendorName.trim()) {
      toast.warning('Vendor name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/finance/purchase-orders', form);
      toast.success(res.data?.message || 'Purchase Order created!');
      setModalOpen(false);
      setForm({ vendorName: '', vendorEmail: '', vendorPhone: '', vendorGstin: '', expectedDate: '', notes: '', items: [{ name: '', quantity: 1, rate: 0, taxRate: 18 }] });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async (po) => {
    if (!window.confirm(`Convert ${po.poNumber} (${po.vendorName}) into a Finance Expense bill?`)) return;
    try {
      const res = await api.post(`/finance/purchase-orders/${po._id}/convert-to-expense`);
      toast.success(res.data?.message || 'Converted to Expense bill!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to convert PO.');
    }
  };

  const handleDelete = async (po) => {
    if (!window.confirm(`Delete Purchase Order ${po.poNumber}?`)) return;
    try {
      await api.delete(`/finance/purchase-orders/${po._id}`);
      toast.success(`${po.poNumber} deleted.`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to delete PO.');
    }
  };

  const handleShareVendorLink = async (po) => {
    try {
      const res = await api.post(`/vendor-portal/po/${po._id}/share-link`);
      const fullUrl = `${window.location.origin}${res.data?.sharePath}`;
      try {
        await navigator.clipboard.writeText(fullUrl);
        toast.success(`Vendor Portal link copied: ${fullUrl}`);
      } catch {
        toast.success(`Vendor Portal link ready: ${fullUrl}`);
      }
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate vendor link.');
    }
  };

  const updateItem = (idx, key, val) => {
    setForm((p) => ({
      ...p,
      items: p.items.map((it, i) => (i === idx ? { ...it, [key]: val } : it)),
    }));
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Purchase Orders</h1>
          <p className="pro-hero-sub">Manage vendor POs, approvals &amp; 1-click conversion into Finance Expense bills.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setModalOpen(true)}><FiPlus /> New PO</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi"><div className="pro-kpi-label">Total POs</div><div className="pro-kpi-val">{summary.count}</div></div>
        <div className="pro-kpi"><div className="pro-kpi-label">Open (Draft/Sent)</div><div className="pro-kpi-val" style={{ color: '#d97706' }}>{summary.openCount}</div></div>
        <div className="pro-kpi"><div className="pro-kpi-label">Total Committed</div><div className="pro-kpi-val">{inr(summary.totalValue)}</div></div>
        <div className="pro-kpi"><div className="pro-kpi-label">Approved / Received</div><div className="pro-kpi-val" style={{ color: '#059669' }}>{inr(summary.approvedValue)}</div></div>
      </div>

      <div className="pro-card" style={{ marginBottom: 16, display: 'flex', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', gap: 8 }}>
          <FiSearch style={{ color: '#64748b' }} />
          <input className="pro-input" placeholder="Search PO#, vendor, GSTIN..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1 }} />
        </div>
        <select className="pro-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ minWidth: 160 }}>
          <option value="">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="approved">Approved</option>
          <option value="received">Received</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="pro-card">
        {loading ? (
          <div className="pro-empty">Loading purchase orders...</div>
        ) : orders.length === 0 ? (
          <div className="pro-empty">No purchase orders yet. Click &ldquo;New PO&rdquo; to create one.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>PO #</th>
                  <th>Vendor</th>
                  <th>Order Date</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Total</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((po) => (
                  <tr key={po._id}>
                    <td style={{ fontWeight: 700 }}>{po.poNumber}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{po.vendorName}</div>
                      {po.vendorGstin && <div style={{ fontSize: 11.5, color: '#64748b' }}>GSTIN: {po.vendorGstin}</div>}
                    </td>
                    <td>{formatDate(po.orderDate)}</td>
                    <td><span className={`pro-badge ${po.status === 'received' || po.status === 'approved' ? 'green' : po.status === 'cancelled' ? 'red' : 'amber'}`} style={{ textTransform: 'capitalize' }}>{po.status}</span></td>
                    <td style={{ textAlign: 'right', fontWeight: 700 }}>{inr(po.total)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button type="button" className="pro-btn pro-btn-ghost" onClick={() => handleShareVendorLink(po)}>
                          <FiShare2 /> Vendor Link
                        </button>
                        {!po.convertedExpenseId && (
                          <button type="button" className="pro-btn pro-btn-primary" onClick={() => handleConvert(po)}>
                            <FiArrowRightCircle /> Convert to Bill
                          </button>
                        )}
                        <button type="button" className="pro-btn pro-btn-ghost" style={{ color: '#dc2626' }} onClick={() => handleDelete(po)}>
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

      <Modal isOpen={modalOpen} onClose={() => !saving && setModalOpen(false)} title="Create Purchase Order" size="lg">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
            <input className="form-input" required placeholder="Vendor Name *" value={form.vendorName} onChange={(e) => setForm({ ...form, vendorName: e.target.value })} />
            <input className="form-input" placeholder="Vendor Email" type="email" value={form.vendorEmail} onChange={(e) => setForm({ ...form, vendorEmail: e.target.value })} />
            <input className="form-input" placeholder="Vendor Phone" value={form.vendorPhone} onChange={(e) => setForm({ ...form, vendorPhone: e.target.value })} />
            <input className="form-input" placeholder="Vendor GSTIN" value={form.vendorGstin} onChange={(e) => setForm({ ...form, vendorGstin: e.target.value })} />
            <input className="form-input" type="date" value={form.expectedDate} onChange={(e) => setForm({ ...form, expectedDate: e.target.value })} />
          </div>

          <div>
            <div style={{ fontWeight: 700, marginBottom: 8, fontSize: 13 }}>Line Items</div>
            {form.items.map((item, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 80px 100px 80px', gap: 8, marginBottom: 8 }}>
                <input className="form-input" required placeholder="Item description" value={item.name} onChange={(e) => updateItem(idx, 'name', e.target.value)} />
                <input className="form-input" type="number" min="1" placeholder="Qty" value={item.quantity} onChange={(e) => updateItem(idx, 'quantity', e.target.value)} />
                <input className="form-input" type="number" min="0" step="0.01" placeholder="Rate ₹" value={item.rate} onChange={(e) => updateItem(idx, 'rate', e.target.value)} />
                <input className="form-input" type="number" min="0" placeholder="GST %" value={item.taxRate} onChange={(e) => updateItem(idx, 'taxRate', e.target.value)} />
              </div>
            ))}
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setForm((p) => ({ ...p, items: [...p.items, { name: '', quantity: 1, rate: 0, taxRate: 18 }] }))}
            >
              + Add Line Item
            </button>
          </div>

          <textarea className="form-input" rows={2} placeholder="Terms / delivery notes..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => setModalOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>{saving ? 'Creating...' : 'Create Purchase Order'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
