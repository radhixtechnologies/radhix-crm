import { useEffect, useState, useCallback } from 'react';
import { FiGrid, FiPlus, FiRefreshCw, FiX, FiCheckCircle } from 'react-icons/fi';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const CLP_STAGES = [
  { label: 'Booking Token', pct: 10 },
  { label: 'On Allotment / Agreement', pct: 15 },
  { label: 'Plinth / Foundation Complete', pct: 15 },
  { label: 'Mid-Slab Casting', pct: 20 },
  { label: 'Brickwork & Plaster', pct: 20 },
  { label: 'Flooring & Possession', pct: 20 },
];

export default function RealEstateMatrix() {
  const [towers, setTowers] = useState([]);
  const [summary, setSummary] = useState({ total: 0, available: 0, reserved: 0, sold: 0, rented: 0, availableValue: 0 });
  const [loading, setLoading] = useState(true);
  const [selectedUnit, setSelectedUnit] = useState(null);
  const [editForm, setEditForm] = useState({ status: 'available', heldByName: '', heldByPhone: '', holdExpiresAt: '', bookingNotes: '', reraId: '' });
  const [showAdd, setShowAdd] = useState(false);
  const [newUnit, setNewUnit] = useState({
    tower: 'Tower A',
    floor: 1,
    unitNumber: '101',
    propertyType: 'apartment',
    price: 5500000,
    areaSqft: 1250,
    bedrooms: 2,
    facing: 'East',
    city: 'Mumbai',
    reraId: '',
  });

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    try {
      const res = await proSuiteService.getRealEstateMatrix();
      setTowers(res.data?.towers || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load unit matrix');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMatrix();
  }, [loadMatrix]);

  const openUnit = (unit) => {
    setSelectedUnit(unit);
    setEditForm({
      status: unit.status || 'available',
      heldByName: unit.heldByName || '',
      heldByPhone: unit.heldByPhone || '',
      holdExpiresAt: unit.holdExpiresAt ? String(unit.holdExpiresAt).slice(0, 10) : '',
      bookingNotes: unit.bookingNotes || '',
      reraId: unit.reraId || '',
    });
  };

  const handleSaveUnit = async (e) => {
    e.preventDefault();
    if (!selectedUnit) return;
    try {
      await proSuiteService.updateMatrixUnit(selectedUnit._id, editForm);
      toast.success('Unit status updated!');
      setSelectedUnit(null);
      loadMatrix();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    }
  };

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.createMatrixUnit(newUnit);
      toast.success('Unit added to matrix!');
      setShowAdd(false);
      loadMatrix();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not add unit');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiGrid style={{ color: '#059669' }} /> Real Estate Tower &amp; Unit Matrix</h1>
          <p className="pro-hero-sub">Color-coded floor inventory (Available / Hold / Sold), RERA tracking &amp; CLP payment schedule.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadMatrix}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-emerald" onClick={() => setShowAdd(true)}><FiPlus /> Add Unit</button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label">Total Units</div>
          <div className="pro-kpi-val">{summary.total}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Available</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>{summary.available}</div>
          <div className="pro-kpi-sub">₹{(summary.availableValue / 100000).toFixed(1)} L inventory</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">On Hold / Reserved</div>
          <div className="pro-kpi-val" style={{ color: '#d97706' }}>{summary.reserved}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Sold / Rented</div>
          <div className="pro-kpi-val" style={{ color: '#dc2626' }}>{summary.sold + summary.rented}</div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <span className="pro-badge green">● Available</span>
        <span className="pro-badge amber">● Hold / Reserved</span>
        <span className="pro-badge red">● Sold</span>
        <span className="pro-badge sky">● Rented</span>
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading tower matrix...</div>
      ) : towers.length === 0 ? (
        <div className="pro-card pro-empty">No units yet. Click <strong>Add Unit</strong> to populate your first tower.</div>
      ) : (
        towers.map((tower) => (
          <div key={tower.name} className="pro-card">
            <h3 style={{ margin: '0 0 14px', fontSize: 17 }}>{tower.name}</h3>
            {tower.floors.map((f) => (
              <div key={f.floor} className="re-floor-row">
                <div className="re-floor-label">Floor {f.floor}</div>
                <div className="re-units-strip">
                  {f.units.map((u) => (
                    <button key={u._id} type="button" className={`re-unit-tile ${u.status}`} onClick={() => openUnit(u)}>
                      <div style={{ fontWeight: 800, fontSize: 14 }}>{u.unitNumber}</div>
                      <div style={{ fontSize: 11, opacity: 0.85 }}>{u.bedrooms ? `${u.bedrooms} BHK · ` : ''}{u.areaSqft || 0} sqft</div>
                      <div style={{ fontWeight: 700, fontSize: 12, marginTop: 4 }}>₹{(u.price / 100000).toFixed(2)} L</div>
                      {u.heldByName && <div style={{ fontSize: 10.5, marginTop: 2 }}>Hold: {u.heldByName}</div>}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))
      )}

      {selectedUnit && (
        <div className="pro-modal-backdrop" onClick={() => setSelectedUnit(null)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>{selectedUnit.unitNumber} — {selectedUnit.title}</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setSelectedUnit(null)}><FiX /></button>
            </div>
            <form onSubmit={handleSaveUnit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Status</label>
                  <select className="pro-select" value={editForm.status} onChange={(e) => setEditForm((p) => ({ ...p, status: e.target.value }))}>
                    <option value="available">Available</option>
                    <option value="reserved">Reserved / Hold</option>
                    <option value="sold">Sold</option>
                    <option value="rented">Rented</option>
                  </select>
                </div>
                <div className="pro-field">
                  <label>RERA Registration ID</label>
                  <input className="pro-input" value={editForm.reraId} onChange={(e) => setEditForm((p) => ({ ...p, reraId: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Buyer / Hold Name</label>
                  <input className="pro-input" value={editForm.heldByName} onChange={(e) => setEditForm((p) => ({ ...p, heldByName: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Buyer Phone</label>
                  <input className="pro-input" value={editForm.heldByPhone} onChange={(e) => setEditForm((p) => ({ ...p, heldByPhone: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Hold Expiry Date</label>
                  <input type="date" className="pro-input" value={editForm.holdExpiresAt} onChange={(e) => setEditForm((p) => ({ ...p, holdExpiresAt: e.target.value }))} />
                </div>
              </div>
              <div className="pro-field">
                <label>Booking Notes</label>
                <textarea className="pro-textarea" rows={2} value={editForm.bookingNotes} onChange={(e) => setEditForm((p) => ({ ...p, bookingNotes: e.target.value }))} />
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 12, padding: 12 }}>
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8 }}>CLP Payment Schedule Estimate (₹{selectedUnit.price.toLocaleString('en-IN')})</div>
                {CLP_STAGES.map((st) => (
                  <div key={st.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0' }}>
                    <span>{st.label} ({st.pct}%)</span>
                    <strong>₹{Math.round((selectedUnit.price * st.pct) / 100).toLocaleString('en-IN')}</strong>
                  </div>
                ))}
              </div>

              <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setSelectedUnit(null)}>Close</button>
                <button type="submit" className="pro-btn pro-btn-emerald"><FiCheckCircle /> Save Unit</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="pro-modal-backdrop" onClick={() => setShowAdd(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Add Tower Unit</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowAdd(false)}><FiX /></button>
            </div>
            <form onSubmit={handleCreateUnit} className="pro-form-grid">
              <div className="pro-field">
                <label>Tower Name *</label>
                <input className="pro-input" required value={newUnit.tower} onChange={(e) => setNewUnit((p) => ({ ...p, tower: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Floor #</label>
                <input type="number" className="pro-input" value={newUnit.floor} onChange={(e) => setNewUnit((p) => ({ ...p, floor: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Unit Number *</label>
                <input className="pro-input" required value={newUnit.unitNumber} onChange={(e) => setNewUnit((p) => ({ ...p, unitNumber: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Price (₹)</label>
                <input type="number" className="pro-input" value={newUnit.price} onChange={(e) => setNewUnit((p) => ({ ...p, price: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Area (sqft)</label>
                <input type="number" className="pro-input" value={newUnit.areaSqft} onChange={(e) => setNewUnit((p) => ({ ...p, areaSqft: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Bedrooms (BHK)</label>
                <input type="number" className="pro-input" value={newUnit.bedrooms} onChange={(e) => setNewUnit((p) => ({ ...p, bedrooms: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>Facing</label>
                <input className="pro-input" value={newUnit.facing} onChange={(e) => setNewUnit((p) => ({ ...p, facing: e.target.value }))} />
              </div>
              <div className="pro-field">
                <label>RERA ID</label>
                <input className="pro-input" value={newUnit.reraId} onChange={(e) => setNewUnit((p) => ({ ...p, reraId: e.target.value }))} />
              </div>
              <div className="pro-actions" style={{ gridColumn: '1 / -1', justifyContent: 'flex-end', marginTop: 8 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-emerald">Create Unit</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
