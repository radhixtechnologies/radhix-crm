import { useCallback, useEffect, useState } from 'react';
import { FiAlertTriangle, FiCalendar, FiCheck, FiPackage, FiPlus, FiRefreshCw, FiTrash2, FiUserCheck } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export default function GrnAndVisitorsPage() {
  const [tab, setTab] = useState('grn');
  const [data, setData] = useState({ grns: [], visitors: [], lowStock: [], amcJobs: [] });
  const [loading, setLoading] = useState(true);

  const [grnForm, setGrnForm] = useState({ vendorName: '', poReference: '', warehouseName: 'Main Warehouse', itemName: '', sku: '', orderedQty: 1, receivedQty: 1, rate: '' });
  const [vpForm, setVpForm] = useState({ visitorName: '', phone: '', companyName: '', purpose: 'Business Meeting', hostName: '', vehicleNumber: '' });
  const [amcForm, setAmcForm] = useState({ customerName: '', customerPhone: '', address: '', technicianName: '', startDate: new Date().toISOString().slice(0, 10), visits: 4, intervalDays: 90 });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/operations/grn-visitors/overview');
      if (res.data?.data) setData(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load operations hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addGrn = async (e) => {
    e.preventDefault();
    try {
      await api.post('/operations/grn-visitors/grn', {
        vendorName: grnForm.vendorName,
        poReference: grnForm.poReference,
        warehouseName: grnForm.warehouseName,
        items: [{ name: grnForm.itemName, sku: grnForm.sku, orderedQty: Number(grnForm.orderedQty), receivedQty: Number(grnForm.receivedQty), rate: Number(grnForm.rate) || 0 }],
      });
      toast.success('GRN recorded & SKU stock updated!');
      setGrnForm({ vendorName: '', poReference: '', warehouseName: 'Main Warehouse', itemName: '', sku: '', orderedQty: 1, receivedQty: 1, rate: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'GRN failed.');
    }
  };

  const addVisitor = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/operations/grn-visitors/visitors', vpForm);
      toast.success(res.data?.message || 'Visitor checked in!');
      setVpForm({ visitorName: '', phone: '', companyName: '', purpose: 'Business Meeting', hostName: '', vehicleNumber: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Check-in failed.');
    }
  };

  const checkOut = async (id) => {
    try {
      await api.patch(`/operations/grn-visitors/visitors/${id}/checkout`);
      toast.success('Visitor checked out!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Check-out failed.');
    }
  };

  const scheduleAmc = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/operations/grn-visitors/amc/schedule', amcForm);
      toast.success(res.data?.message || 'AMC visits scheduled!');
      setAmcForm({ customerName: '', customerPhone: '', address: '', technicianName: '', startDate: new Date().toISOString().slice(0, 10), visits: 4, intervalDays: 90 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Schedule failed.');
    }
  };

  const removeRow = async (url, label) => {
    if (!window.confirm(`Delete "${label}"?`)) return;
    try {
      await api.delete(url);
      toast.success(`Deleted "${label}".`);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiPackage style={{ color: '#059669' }} /> GRN, Gate Pass &amp; AMC Scheduler</h1>
          <p className="pro-hero-sub">Goods Receipt Notes with auto stock sync, low-stock alerts, reception visitor passes &amp; preventive maintenance.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'grn' ? 'active' : ''}`} onClick={() => setTab('grn')}><FiPackage /> GRN &amp; Low Stock ({data.lowStock.length})</button>
        <button type="button" className={`pro-tab ${tab === 'visitors' ? 'active' : ''}`} onClick={() => setTab('visitors')}><FiUserCheck /> Visitor Gate Pass ({data.visitors.filter((v) => v.status === 'checked_in').length} inside)</button>
        <button type="button" className={`pro-tab ${tab === 'amc' ? 'active' : ''}`} onClick={() => setTab('amc')}><FiCalendar /> AMC Maintenance ({data.amcJobs.length})</button>
      </div>

      {tab === 'grn' && (
        <div className="pro-grid-main-side">
          <div style={{ display: 'grid', gap: 16 }}>
            {data.lowStock.length > 0 && (
              <div className="pro-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                <h3 style={{ margin: '0 0 10px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, color: '#d97706' }}><FiAlertTriangle /> Low-Stock Reorder Alerts ({data.lowStock.length})</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {data.lowStock.map((p) => (
                    <span key={p._id} className="pro-badge amber">{p.name} ({p.sku}): {p.stockQuantity} / min {p.minStockLevel} {p.unit}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="pro-card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Recent Goods Receipt Notes (GRN)</h3>
              {loading ? <div className="pro-empty">Loading...</div> : !data.grns.length ? <div className="pro-empty">No GRN entries yet.</div> : (
                <div className="pro-table-wrap">
                  <table className="pro-table">
                    <thead><tr><th>GRN #</th><th>Vendor / PO</th><th>Warehouse</th><th>Value</th><th>Status</th><th /></tr></thead>
                    <tbody>
                      {data.grns.map((g) => (
                        <tr key={g._id}>
                          <td><strong>{g.grnNumber}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{formatDate(g.receivedAt)}</div></td>
                          <td>{g.vendorName}<div style={{ fontSize: 11.5, opacity: 0.7 }}>{g.poReference || '—'}</div></td>
                          <td>{g.warehouseName}</td>
                          <td>{inr(g.totalValue)}</td>
                          <td><span className={`pro-badge ${g.status === 'partial' ? 'amber' : 'green'}`}>{g.status}</span></td>
                          <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeRow(`/operations/grn-visitors/grn/${g._id}`, g.grnNumber)}><FiTrash2 /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
          <form className="pro-card" onSubmit={addGrn} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Receive Stock (Create GRN)</h3>
            <input className="pro-input" required placeholder="Vendor Name *" value={grnForm.vendorName} onChange={(e) => setGrnForm({ ...grnForm, vendorName: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="PO Reference #" value={grnForm.poReference} onChange={(e) => setGrnForm({ ...grnForm, poReference: e.target.value })} />
              <input className="pro-input" placeholder="Warehouse" value={grnForm.warehouseName} onChange={(e) => setGrnForm({ ...grnForm, warehouseName: e.target.value })} />
            </div>
            <input className="pro-input" required placeholder="Item Name *" value={grnForm.itemName} onChange={(e) => setGrnForm({ ...grnForm, itemName: e.target.value })} />
            <input className="pro-input" placeholder="Product SKU (optional auto stock sync)" value={grnForm.sku} onChange={(e) => setGrnForm({ ...grnForm, sku: e.target.value })} />
            <div className="pro-form-grid">
              <input type="number" className="pro-input" min="0" placeholder="Ordered Qty" value={grnForm.orderedQty} onChange={(e) => setGrnForm({ ...grnForm, orderedQty: e.target.value })} />
              <input type="number" className="pro-input" min="1" required placeholder="Received Qty *" value={grnForm.receivedQty} onChange={(e) => setGrnForm({ ...grnForm, receivedQty: e.target.value })} />
              <input type="number" className="pro-input" min="0" placeholder="Unit Rate ₹" value={grnForm.rate} onChange={(e) => setGrnForm({ ...grnForm, rate: e.target.value })} />
            </div>
            <button type="submit" className="pro-btn pro-btn-emerald">Create GRN &amp; Update Stock</button>
          </form>
        </div>
      )}

      {tab === 'visitors' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!data.visitors.length ? <div className="pro-empty">No visitor gate passes issued yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Pass / Badge</th><th>Visitor</th><th>Host</th><th>Purpose</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {data.visitors.map((v) => (
                      <tr key={v._id}>
                        <td><strong>{v.passNumber}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>Badge: {v.badgeCode}</div></td>
                        <td><strong>{v.visitorName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{v.companyName || v.phone || 'Guest'}</div></td>
                        <td>{v.hostName}</td>
                        <td>{v.purpose}</td>
                        <td><span className={`pro-badge ${v.status === 'checked_in' ? 'green' : 'slate'}`}>{v.status.replace('_', ' ')}</span></td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {v.status === 'checked_in' && <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" onClick={() => checkOut(v._id)}><FiCheck /> Out</button>}
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeRow(`/operations/grn-visitors/visitors/${v._id}`, v.visitorName)}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addVisitor} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Issue Visitor Gate Pass</h3>
            <input className="pro-input" required placeholder="Visitor Name *" value={vpForm.visitorName} onChange={(e) => setVpForm({ ...vpForm, visitorName: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="Phone" value={vpForm.phone} onChange={(e) => setVpForm({ ...vpForm, phone: e.target.value })} />
              <input className="pro-input" placeholder="Company" value={vpForm.companyName} onChange={(e) => setVpForm({ ...vpForm, companyName: e.target.value })} />
            </div>
            <input className="pro-input" required placeholder="Host Employee Name *" value={vpForm.hostName} onChange={(e) => setVpForm({ ...vpForm, hostName: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="Purpose" value={vpForm.purpose} onChange={(e) => setVpForm({ ...vpForm, purpose: e.target.value })} />
              <input className="pro-input" placeholder="Vehicle #" value={vpForm.vehicleNumber} onChange={(e) => setVpForm({ ...vpForm, vehicleNumber: e.target.value })} />
            </div>
            <button type="submit" className="pro-btn pro-btn-primary">Check In Visitor</button>
          </form>
        </div>
      )}

      {tab === 'amc' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Scheduled AMC Service Jobs</h3>
            {!data.amcJobs.length ? <div className="pro-empty">No AMC maintenance visits scheduled yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Job #</th><th>Customer</th><th>Visit Date</th><th>Technician</th><th>Status</th></tr></thead>
                  <tbody>
                    {data.amcJobs.map((j) => (
                      <tr key={j._id}>
                        <td><strong>{j.jobNumber}</strong></td>
                        <td>{j.customerName}<div style={{ fontSize: 11.5, opacity: 0.7 }}>{j.address || j.customerPhone || '—'}</div></td>
                        <td>{formatDate(j.scheduledDate)}</td>
                        <td>{j.technicianName || 'Unassigned'}</td>
                        <td><span className={`pro-badge ${j.status === 'completed' ? 'green' : 'indigo'}`}>{j.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={scheduleAmc} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiCalendar /> Auto-Schedule AMC Series</h3>
            <input className="pro-input" required placeholder="Client / Customer Name *" value={amcForm.customerName} onChange={(e) => setAmcForm({ ...amcForm, customerName: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="Phone" value={amcForm.customerPhone} onChange={(e) => setAmcForm({ ...amcForm, customerPhone: e.target.value })} />
              <input className="pro-input" placeholder="Assigned Technician" value={amcForm.technicianName} onChange={(e) => setAmcForm({ ...amcForm, technicianName: e.target.value })} />
            </div>
            <input className="pro-input" placeholder="Site Address" value={amcForm.address} onChange={(e) => setAmcForm({ ...amcForm, address: e.target.value })} />
            <div className="pro-form-grid">
              <div className="pro-field"><label>First Visit</label><input type="date" className="pro-input" value={amcForm.startDate} onChange={(e) => setAmcForm({ ...amcForm, startDate: e.target.value })} /></div>
              <div className="pro-field"><label>Visits</label><input type="number" className="pro-input" min="1" max="12" value={amcForm.visits} onChange={(e) => setAmcForm({ ...amcForm, visits: e.target.value })} /></div>
              <div className="pro-field"><label>Gap (days)</label><input type="number" className="pro-input" min="7" max="365" value={amcForm.intervalDays} onChange={(e) => setAmcForm({ ...amcForm, intervalDays: e.target.value })} /></div>
            </div>
            <button type="submit" className="pro-btn pro-btn-primary">Generate AMC Schedule</button>
          </form>
        </div>
      )}
    </div>
  );
}
