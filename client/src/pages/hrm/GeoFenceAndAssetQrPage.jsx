import { useCallback, useEffect, useState } from 'react';
import { FiCheckCircle, FiMapPin, FiNavigation, FiPlus, FiPrinter, FiRefreshCw, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

export default function GeoFenceAndAssetQrPage() {
  const [tab, setTab] = useState('geofence');
  const [data, setData] = useState({ zones: [], assets: [], audits: [] });
  const [loading, setLoading] = useState(true);
  const [punchResult, setPunchResult] = useState(null);

  const [zoneForm, setZoneForm] = useState({ name: '', address: '', lat: '', lng: '', radiusMeters: 150 });
  const [auditForm, setAuditForm] = useState({ assetId: '', assetCode: '', assetName: '', condition: 'verified', location: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/phase3/geo-assets/overview');
      if (res.data?.data) setData(res.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load geo-fence & asset audit hub.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const fillCurrentGps = (cb) => {
    if (!navigator.geolocation) {
      toast.error('Geolocation is not supported by this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        cb(Number(pos.coords.latitude.toFixed(6)), Number(pos.coords.longitude.toFixed(6)));
        toast.success('Current GPS captured!');
      },
      (err) => toast.error(err.message || 'Location permission denied.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const addZone = async (e) => {
    e.preventDefault();
    try {
      await api.post('/phase3/geo-assets/zones', zoneForm);
      toast.success('Geo-fence zone saved!');
      setZoneForm({ name: '', address: '', lat: '', lng: '', radiusMeters: 150 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const testPunch = (zone) => {
    fillCurrentGps(async (lat, lng) => {
      try {
        const res = await api.post('/phase3/geo-assets/verify-punch', { zoneId: zone._id, lat, lng });
        setPunchResult(res.data?.data || null);
        if (res.data?.data?.inside) toast.success(res.data.message);
        else toast.warning(res.data?.message || 'Outside allowed radius.');
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Check failed.');
      }
    });
  };

  const removeZone = async (id, name) => {
    if (!window.confirm(`Delete zone "${name}"?`)) return;
    try {
      await api.delete(`/phase3/geo-assets/zones/${id}`);
      toast.success('Zone deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const addAudit = async (e) => {
    e.preventDefault();
    try {
      await api.post('/phase3/geo-assets/audits', auditForm);
      toast.success('Asset audit logged!');
      setAuditForm({ assetId: '', assetCode: '', assetName: '', condition: 'verified', location: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Audit failed.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiMapPin style={{ color: '#059669' }} /> Geo-Fence Attendance &amp; Asset QR Audit</h1>
          <p className="pro-hero-sub">GPS office radius locks for attendance punching plus printable asset stickers &amp; audit verification log.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={() => window.print()}><FiPrinter /> Print Labels</button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'geofence' ? 'active' : ''}`} onClick={() => setTab('geofence')}><FiMapPin /> Geo-Fence Zones ({data.zones.length})</button>
        <button type="button" className={`pro-tab ${tab === 'assets' ? 'active' : ''}`} onClick={() => setTab('assets')}><FiCheckCircle /> Asset QR Labels &amp; Audit ({data.audits.length})</button>
      </div>

      {tab === 'geofence' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {punchResult && (
              <div className="pro-kpi" style={{ marginBottom: 14, borderLeft: `4px solid ${punchResult.inside ? '#10b981' : '#dc2626'}` }}>
                <strong>{punchResult.zoneName}: {punchResult.inside ? 'INSIDE RADIUS (Punch Allowed)' : 'OUTSIDE RADIUS'}</strong>
                <div style={{ fontSize: 12.5 }}>Distance: {punchResult.distanceMeters}m / Allowed: {punchResult.radiusMeters}m</div>
              </div>
            )}
            {loading ? <div className="pro-empty">Loading zones...</div> : !data.zones.length ? (
              <div className="pro-empty">No branch geo-fence zones created yet.</div>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Branch / Zone</th><th>Coordinates</th><th>Radius</th><th>Actions</th></tr></thead>
                  <tbody>
                    {data.zones.map((z) => (
                      <tr key={z._id}>
                        <td><strong>{z.name}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{z.address || '—'}</div></td>
                        <td><code>{z.lat}, {z.lng}</code></td>
                        <td>{z.radiusMeters} m</td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => testPunch(z)}><FiNavigation /> Verify GPS</button>
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => removeZone(z._id, z.name)}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addZone} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Office Geo-Fence</h3>
            <input className="pro-input" required placeholder="Office / Branch Name *" value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} />
            <input className="pro-input" placeholder="Address / Landmark" value={zoneForm.address} onChange={(e) => setZoneForm({ ...zoneForm, address: e.target.value })} />
            <div className="pro-form-grid">
              <input type="number" step="any" required className="pro-input" placeholder="Latitude *" value={zoneForm.lat} onChange={(e) => setZoneForm({ ...zoneForm, lat: e.target.value })} />
              <input type="number" step="any" required className="pro-input" placeholder="Longitude *" value={zoneForm.lng} onChange={(e) => setZoneForm({ ...zoneForm, lng: e.target.value })} />
            </div>
            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => fillCurrentGps((lat, lng) => setZoneForm((p) => ({ ...p, lat, lng })))}><FiNavigation /> Use My Current GPS</button>
            <div className="pro-field"><label>Allowed Radius (meters)</label><input type="number" min="20" max="5000" className="pro-input" value={zoneForm.radiusMeters} onChange={(e) => setZoneForm({ ...zoneForm, radiusMeters: e.target.value })} /></div>
            <button type="submit" className="pro-btn pro-btn-primary">Save Geo-Fence Zone</button>
          </form>
        </div>
      )}

      {tab === 'assets' && (
        <div className="pro-grid-main-side">
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="pro-card printable-area">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Printable Asset Tag Labels</h3>
              {!data.assets.length ? <div className="pro-empty">No assets registered yet in HRM → Assets.</div> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 10 }}>
                  {data.assets.map((a) => (
                    <div key={a._id} style={{ border: '1.5px dashed #94a3b8', borderRadius: 10, padding: 12, textAlign: 'center' }}>
                      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.08em', opacity: 0.7 }}>RADHIX ASSET TAG</div>
                      <div style={{ fontFamily: 'monospace', fontSize: 16, fontWeight: 800, margin: '4px 0' }}>{a.assetId}</div>
                      <div style={{ fontSize: 12.5, fontWeight: 700 }}>{a.name}</div>
                      <div style={{ fontSize: 11, opacity: 0.7 }}>{a.brand || a.type} · {a.currentStatus}</div>
                      <button
                        type="button"
                        className="pro-btn pro-btn-ghost pro-btn-sm"
                        style={{ marginTop: 8 }}
                        onClick={() => setAuditForm({ ...auditForm, assetId: a._id, assetCode: a.assetId, assetName: a.name })}
                      >
                        Audit Tag
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pro-card">
              <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Recent Verification Audits</h3>
              {!data.audits.length ? <div className="pro-empty">No audits logged yet.</div> : (
                <div className="pro-table-wrap">
                  <table className="pro-table">
                    <thead><tr><th>Date</th><th>Asset</th><th>Condition</th><th>Location</th><th>By</th></tr></thead>
                    <tbody>
                      {data.audits.map((au) => (
                        <tr key={au._id}>
                          <td>{formatDate(au.auditedAt)}</td>
                          <td><strong>{au.assetCode}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{au.assetName}</div></td>
                          <td><span className={`pro-badge ${au.condition === 'verified' ? 'green' : au.condition === 'missing' ? 'red' : 'amber'}`}>{au.condition.replace('_', ' ')}</span></td>
                          <td>{au.location || '—'}</td>
                          <td>{au.auditedBy?.name || 'Staff'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <form className="pro-card" onSubmit={addAudit} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiCheckCircle /> Log Asset Audit</h3>
            <input className="pro-input" required placeholder="Asset Code (e.g. LAP-001) *" value={auditForm.assetCode} onChange={(e) => setAuditForm({ ...auditForm, assetCode: e.target.value })} />
            <input className="pro-input" required placeholder="Asset Name *" value={auditForm.assetName} onChange={(e) => setAuditForm({ ...auditForm, assetName: e.target.value })} />
            <select className="pro-select" value={auditForm.condition} onChange={(e) => setAuditForm({ ...auditForm, condition: e.target.value })}>
              <option value="verified">Verified (Good Condition)</option>
              <option value="damaged">Damaged</option>
              <option value="under_repair">Under Repair</option>
              <option value="missing">Missing</option>
            </select>
            <input className="pro-input" placeholder="Verified Location / Desk" value={auditForm.location} onChange={(e) => setAuditForm({ ...auditForm, location: e.target.value })} />
            <textarea className="pro-textarea" rows={2} placeholder="Audit notes" value={auditForm.notes} onChange={(e) => setAuditForm({ ...auditForm, notes: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Save Audit Entry</button>
          </form>
        </div>
      )}
    </div>
  );
}
