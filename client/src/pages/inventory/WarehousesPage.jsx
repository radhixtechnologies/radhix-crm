import { useCallback, useEffect, useState } from 'react';
import { FiPackage, FiPlus, FiRefreshCw, FiRepeat, FiX } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function WarehousesPage() {
  const [warehouses, setWarehouses] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [saving, setSaving] = useState(false);
  const [whForm, setWhForm] = useState({ name: '', code: '', city: '', managerName: '', capacityUnits: 1000, currentStockUnits: 0 });
  const [trForm, setTrForm] = useState({ fromWarehouseId: '', toWarehouseId: '', productName: '', quantity: '', reference: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/inventory/warehouses');
      const data = res.data?.data || {};
      setWarehouses(data.warehouses || []);
      setTransfers(data.transfers || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load warehouses.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const totalCapacity = warehouses.reduce((s, w) => s + Number(w.capacityUnits || 0), 0);
  const totalStock = warehouses.reduce((s, w) => s + Number(w.currentStockUnits || 0), 0);
  const utilization = totalCapacity > 0 ? Math.min(100, Math.round((totalStock / totalCapacity) * 100)) : 0;

  const handleAddWarehouse = async (e) => {
    e.preventDefault();
    if (!whForm.name.trim() || !whForm.code.trim()) {
      toast.error('Warehouse name and code are required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/inventory/warehouses', whForm);
      toast.success(res.data?.message || 'Warehouse added!');
      setShowAdd(false);
      setWhForm({ name: '', code: '', city: '', managerName: '', capacityUnits: 1000, currentStockUnits: 0 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create warehouse.');
    } finally {
      setSaving(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!trForm.fromWarehouseId || !trForm.toWarehouseId || !trForm.productName.trim() || Number(trForm.quantity) <= 0) {
      toast.error('Select both warehouses, product name, and positive quantity.');
      return;
    }
    if (trForm.fromWarehouseId === trForm.toWarehouseId) {
      toast.error('Source and destination warehouses must be different.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/inventory/warehouses/transfer', { ...trForm, quantity: Number(trForm.quantity) });
      toast.success(res.data?.message || 'Stock transferred!');
      setShowTransfer(false);
      setTrForm({ fromWarehouseId: '', toWarehouseId: '', productName: '', quantity: '', reference: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Stock transfer failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">Multi-Warehouse Inventory &amp; Stock Transfer</h1>
          <p className="pro-hero-sub">Manage godowns, track stock capacity &amp; transfer units across locations with audit trail.</p>
        </div>
        <div className="pro-hero-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-ghost" disabled={warehouses.length < 2} onClick={() => setShowTransfer(true)}>
            <FiRepeat /> Transfer Stock
          </button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={() => setShowAdd(true)}>
            <FiPlus /> Add Warehouse
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Active Warehouses</span>
          <strong className="pro-kpi-value">{warehouses.length}</strong>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Total Stock Units</span>
          <strong className="pro-kpi-value">{totalStock.toLocaleString('en-IN')}</strong>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Total Capacity</span>
          <strong className="pro-kpi-value">{totalCapacity.toLocaleString('en-IN')}</strong>
        </div>
        <div className="pro-kpi-card">
          <span className="pro-kpi-label">Capacity Utilization</span>
          <strong className="pro-kpi-value">{utilization}%</strong>
        </div>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading warehouses &amp; transfers...</div>
      ) : (
        <>
          <div className="pro-card" style={{ marginBottom: 18 }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FiPackage /> Warehouse Directory
            </h2>
            {warehouses.length === 0 ? (
              <div className="pro-empty">No warehouses yet. Add your first warehouse to start tracking stock across locations.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
                {warehouses.map((w) => {
                  const pct = w.capacityUnits > 0 ? Math.min(100, Math.round((Number(w.currentStockUnits || 0) / w.capacityUnits) * 100)) : 0;
                  const barColor = pct >= 90 ? '#dc2626' : pct >= 70 ? '#d97706' : '#4f46e5';
                  return (
                    <div key={w._id} className="pro-kpi-card" style={{ alignItems: 'stretch', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 15 }}>{w.name}</strong>
                        <span className="pro-badge pro-badge-info">{w.code}</span>
                      </div>
                      <div style={{ fontSize: 13, opacity: 0.78 }}>
                        {w.city || 'Location not set'} {w.managerName ? `· Mgr: ${w.managerName}` : ''}
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>
                        {Number(w.currentStockUnits || 0).toLocaleString('en-IN')} / {Number(w.capacityUnits || 0).toLocaleString('en-IN')} units ({pct}%)
                      </div>
                      <div style={{ height: 8, borderRadius: 999, background: 'rgba(148,163,184,0.22)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: barColor, transition: 'width 0.3s ease' }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pro-card">
            <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
              <FiRepeat /> Recent Stock Transfers
            </h2>
            {transfers.length === 0 ? (
              <div className="pro-empty">No transfers recorded yet.</div>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference</th>
                      <th>Product</th>
                      <th>From</th>
                      <th>To</th>
                      <th>Quantity</th>
                      <th>Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transfers.map((tr) => (
                      <tr key={tr._id}>
                        <td>{formatDate(tr.createdAt)}</td>
                        <td><span className="pro-badge pro-badge-neutral">{tr.reference || '—'}</span></td>
                        <td style={{ fontWeight: 600 }}>{tr.productName}</td>
                        <td>{tr.fromWarehouse ? `${tr.fromWarehouse.name} (${tr.fromWarehouse.code})` : '—'}</td>
                        <td>{tr.toWarehouse ? `${tr.toWarehouse.name} (${tr.toWarehouse.code})` : '—'}</td>
                        <td><strong>{Number(tr.quantity || 0).toLocaleString('en-IN')}</strong></td>
                        <td>{tr.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {showAdd && (
        <div className="pro-modal-backdrop" onClick={() => setShowAdd(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleAddWarehouse}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Add Warehouse</h3>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowAdd(false)}><FiX /></button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <label>Name *<input className="pro-input" required value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="e.g. Delhi Main Godown" /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>Code *<input className="pro-input" required value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value.toUpperCase() })} placeholder="DEL-01" /></label>
                <label>City<input className="pro-input" value={whForm.city} onChange={(e) => setWhForm({ ...whForm, city: e.target.value })} placeholder="New Delhi" /></label>
              </div>
              <label>Manager Name<input className="pro-input" value={whForm.managerName} onChange={(e) => setWhForm({ ...whForm, managerName: e.target.value })} placeholder="e.g. Rahul Sharma" /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>Capacity (units)<input className="pro-input" type="number" min="0" value={whForm.capacityUnits} onChange={(e) => setWhForm({ ...whForm, capacityUnits: e.target.value })} /></label>
                <label>Opening Stock<input className="pro-input" type="number" min="0" value={whForm.currentStockUnits} onChange={(e) => setWhForm({ ...whForm, currentStockUnits: e.target.value })} /></label>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Create Warehouse'}</button>
            </div>
          </form>
        </div>
      )}

      {showTransfer && (
        <div className="pro-modal-backdrop" onClick={() => setShowTransfer(false)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={handleTransfer}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3 style={{ margin: 0 }}>Transfer Stock Between Warehouses</h3>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowTransfer(false)}><FiX /></button>
            </div>
            <div style={{ display: 'grid', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>From Warehouse *
                  <select className="pro-input" required value={trForm.fromWarehouseId} onChange={(e) => setTrForm({ ...trForm, fromWarehouseId: e.target.value })}>
                    <option value="">Select source</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>{w.name} ({w.currentStockUnits} avail)</option>
                    ))}
                  </select>
                </label>
                <label>To Warehouse *
                  <select className="pro-input" required value={trForm.toWarehouseId} onChange={(e) => setTrForm({ ...trForm, toWarehouseId: e.target.value })}>
                    <option value="">Select destination</option>
                    {warehouses.map((w) => (
                      <option key={w._id} value={w._id}>{w.name} ({w.code})</option>
                    ))}
                  </select>
                </label>
              </div>
              <label>Product / SKU Name *<input className="pro-input" required value={trForm.productName} onChange={(e) => setTrForm({ ...trForm, productName: e.target.value })} placeholder="e.g. Solar Inverter 5kW" /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label>Quantity *<input className="pro-input" type="number" min="1" required value={trForm.quantity} onChange={(e) => setTrForm({ ...trForm, quantity: e.target.value })} /></label>
                <label>Challan / Ref<input className="pro-input" value={trForm.reference} onChange={(e) => setTrForm({ ...trForm, reference: e.target.value })} placeholder="Optional" /></label>
              </div>
              <label>Notes<input className="pro-input" value={trForm.notes} onChange={(e) => setTrForm({ ...trForm, notes: e.target.value })} placeholder="Driver / dispatch remark" /></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowTransfer(false)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary" disabled={saving}>{saving ? 'Transferring...' : 'Confirm Transfer'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
