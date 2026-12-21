import { useEffect, useState, useCallback } from 'react';
import {
  FiMapPin,
  FiNavigation,
  FiPlay,
  FiSquare,
  FiDownload,
  FiRefreshCw,
  FiClock,
  FiCheckCircle,
  FiX,
} from 'react-icons/fi';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const PURPOSES = [
  { value: 'sales_pitch', label: 'Sales Pitch' },
  { value: 'demo', label: 'Product Demo' },
  { value: 'site_visit', label: 'Site Visit' },
  { value: 'follow_up', label: 'Follow-up Meeting' },
  { value: 'payment_collection', label: 'Payment Collection' },
  { value: 'onboarding', label: 'Client Onboarding' },
  { value: 'service', label: 'Service / Support' },
  { value: 'other', label: 'Other' },
];

const OUTCOMES = [
  { value: 'interested', label: 'Interested' },
  { value: 'proposal_requested', label: 'Proposal Requested' },
  { value: 'follow_up_needed', label: 'Follow-up Needed' },
  { value: 'converted', label: 'Converted / Won' },
  { value: 'payment_collected', label: 'Payment Collected' },
  { value: 'rescheduled', label: 'Rescheduled' },
  { value: 'not_interested', label: 'Not Interested' },
];

export default function FieldVisitsHub() {
  const [visits, setVisits] = useState([]);
  const [activeMine, setActiveMine] = useState(null);
  const [summary, setSummary] = useState({ totalVisits: 0, todayVisits: 0, activeCount: 0, completedCount: 0, totalDistanceKm: 0, avgDurationMinutes: 0 });
  const [loading, setLoading] = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [filters, setFilters] = useState({ search: '', status: '', dateFrom: '', dateTo: '' });
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [showCheckOut, setShowCheckOut] = useState(false);
  const [elapsedMin, setElapsedMin] = useState(0);

  const [checkInForm, setCheckInForm] = useState({
    prospectName: '',
    prospectPhone: '',
    purpose: 'sales_pitch',
    notes: '',
    location: { lat: null, lng: null, accuracy: null, address: '' },
  });

  const [checkOutForm, setCheckOutForm] = useState({
    outcome: 'interested',
    notes: '',
    nextFollowUpDate: '',
    location: { lat: null, lng: null, accuracy: null, address: '' },
  });

  const loadVisits = useCallback(async () => {
    setLoading(true);
    try {
      const res = await proSuiteService.getFieldVisits(filters);
      setVisits(res.data?.visits || []);
      setActiveMine(res.data?.activeMine || null);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load field visits');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadVisits();
  }, [loadVisits]);

  useEffect(() => {
    if (!activeMine?.checkInAt) return undefined;
    const tick = () => {
      const mins = Math.max(0, Math.floor((Date.now() - new Date(activeMine.checkInAt).getTime()) / 60000));
      setElapsedMin(mins);
    };
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, [activeMine]);

  const captureGps = (target) => {
    if (!navigator.geolocation) {
      toast.error('GPS is not supported in this browser. Enter address manually.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        };
        if (target === 'in') {
          setCheckInForm((prev) => ({ ...prev, location: { ...prev.location, ...loc } }));
        } else {
          setCheckOutForm((prev) => ({ ...prev, location: { ...prev.location, ...loc } }));
        }
        toast.success(`GPS captured (±${loc.accuracy}m)`);
        setGpsLoading(false);
      },
      (err) => {
        toast.error(err.message || 'Location permission denied. Add address manually.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    try {
      await proSuiteService.checkInFieldVisit(checkInForm);
      toast.success('Field visit check-in recorded!');
      setShowCheckIn(false);
      setCheckInForm({
        prospectName: '',
        prospectPhone: '',
        purpose: 'sales_pitch',
        notes: '',
        location: { lat: null, lng: null, accuracy: null, address: '' },
      });
      loadVisits();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Check-in failed');
    }
  };

  const handleCheckOut = async (e) => {
    e.preventDefault();
    if (!activeMine?._id) return;
    try {
      await proSuiteService.checkOutFieldVisit(activeMine._id, checkOutForm);
      toast.success('Visit completed & saved!');
      setShowCheckOut(false);
      setCheckOutForm({
        outcome: 'interested',
        notes: '',
        nextFollowUpDate: '',
        location: { lat: null, lng: null, accuracy: null, address: '' },
      });
      loadVisits();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Check-out failed');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await proSuiteService.exportFieldVisitsCsv();
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'field-visits.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('CSV export failed');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiMapPin style={{ color: '#059669' }} /> Field Sales GPS Visits</h1>
          <p className="pro-hero-sub">Live client check-in / check-out, GPS proof, route distance &amp; outcome tracking.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={handleExportCsv}>
            <FiDownload /> Export CSV
          </button>
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadVisits}>
            <FiRefreshCw /> Refresh
          </button>
          {activeMine ? (
            <button type="button" className="pro-btn pro-btn-danger" onClick={() => setShowCheckOut(true)}>
              <FiSquare /> Check Out ({elapsedMin}m)
            </button>
          ) : (
            <button type="button" className="pro-btn pro-btn-emerald" onClick={() => setShowCheckIn(true)}>
              <FiPlay /> GPS Check-In
            </button>
          )}
        </div>
      </div>

      {activeMine && (
        <div className="pro-card" style={{ marginBottom: 18, borderLeft: '4px solid #10b981', background: 'linear-gradient(135deg,#ecfdf5,#ffffff)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <span className="pro-badge green">Active Visit</span>
              <h3 style={{ margin: '6px 0 2px', color: '#064e3b' }}>{activeMine.prospectName}</h3>
              <p style={{ margin: 0, fontSize: 13, color: '#047857' }}>
                Started {new Date(activeMine.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {elapsedMin} mins elapsed
                {activeMine.checkInLocation?.address ? ` · ${activeMine.checkInLocation.address}` : ''}
              </p>
            </div>
            <button type="button" className="pro-btn pro-btn-emerald" onClick={() => setShowCheckOut(true)}>
              <FiCheckCircle /> Complete &amp; Check Out
            </button>
          </div>
        </div>
      )}

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiMapPin /> Today&apos;s Visits</div>
          <div className="pro-kpi-val">{summary.todayVisits}</div>
          <div className="pro-kpi-sub">{summary.activeCount} currently active</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiCheckCircle /> Completed</div>
          <div className="pro-kpi-val">{summary.completedCount}</div>
          <div className="pro-kpi-sub">Out of {summary.totalVisits} filtered</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiNavigation /> Route Distance</div>
          <div className="pro-kpi-val">{summary.totalDistanceKm} km</div>
          <div className="pro-kpi-sub">GPS Haversine sum</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiClock /> Avg Visit Time</div>
          <div className="pro-kpi-val">{summary.avgDurationMinutes} min</div>
          <div className="pro-kpi-sub">Per completed meeting</div>
        </div>
      </div>

      <div className="pro-card">
        <div className="pro-form-grid" style={{ marginBottom: 14 }}>
          <input
            className="pro-input"
            placeholder="Search prospect, phone, address..."
            value={filters.search}
            onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
          />
          <select
            className="pro-select"
            value={filters.status}
            onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
          <input
            type="date"
            className="pro-input"
            value={filters.dateFrom}
            onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
          />
          <input
            type="date"
            className="pro-input"
            value={filters.dateTo}
            onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
          />
        </div>

        {loading ? (
          <div className="pro-empty">Loading field visits...</div>
        ) : visits.length === 0 ? (
          <div className="pro-empty">No field visits logged yet. Click <strong>GPS Check-In</strong> to record your first client visit.</div>
        ) : (
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Salesperson</th>
                  <th>Client / Prospect</th>
                  <th>Purpose</th>
                  <th>GPS Pin</th>
                  <th>Duration / Dist</th>
                  <th>Outcome</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((v) => {
                  const hasCoords = v.checkInLocation?.lat != null && v.checkInLocation?.lng != null;
                  return (
                    <tr key={v._id}>
                      <td>
                        <strong>{new Date(v.checkInAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</strong>
                        <div style={{ fontSize: 11.5, color: '#64748b' }}>
                          {new Date(v.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td>{v.user?.name || 'Rep'}</td>
                      <td>
                        <strong>{v.prospectName}</strong>
                        {v.prospectPhone && <div style={{ fontSize: 11.5, color: '#64748b' }}>{v.prospectPhone}</div>}
                      </td>
                      <td>{PURPOSES.find((p) => p.value === v.purpose)?.label || v.purpose}</td>
                      <td>
                        {hasCoords ? (
                          <a
                            href={`https://www.openstreetmap.org/?mlat=${v.checkInLocation.lat}&mlon=${v.checkInLocation.lng}#map=16/${v.checkInLocation.lat}/${v.checkInLocation.lng}`}
                            target="_blank"
                            rel="noreferrer"
                            className="pro-badge sky"
                            style={{ textDecoration: 'none' }}
                          >
                            <FiNavigation size={11} /> View Map
                          </a>
                        ) : (
                          <span style={{ fontSize: 12, color: '#94a3b8' }}>{v.checkInLocation?.address || 'Manual'}</span>
                        )}
                      </td>
                      <td>
                        {v.durationMinutes ? `${v.durationMinutes} min` : '—'}
                        {v.distanceKm > 0 && <div style={{ fontSize: 11.5, color: '#64748b' }}>{v.distanceKm} km</div>}
                      </td>
                      <td>{v.outcome ? <span className="pro-badge indigo">{v.outcome.replace(/_/g, ' ')}</span> : '—'}</td>
                      <td>
                        <span className={`pro-badge ${v.status === 'active' ? 'green' : 'slate'}`}>{v.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCheckIn && (
        <div className="pro-modal-backdrop" onClick={() => setShowCheckIn(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Start GPS Field Check-In</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowCheckIn(false)}><FiX /></button>
            </div>
            <form onSubmit={handleCheckIn} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Prospect / Client Name *</label>
                  <input className="pro-input" required value={checkInForm.prospectName} onChange={(e) => setCheckInForm((p) => ({ ...p, prospectName: e.target.value }))} />
                </div>
                <div className="pro-field">
                  <label>Phone</label>
                  <input className="pro-input" value={checkInForm.prospectPhone} onChange={(e) => setCheckInForm((p) => ({ ...p, prospectPhone: e.target.value }))} />
                </div>
              </div>
              <div className="pro-field">
                <label>Visit Purpose</label>
                <select className="pro-select" value={checkInForm.purpose} onChange={(e) => setCheckInForm((p) => ({ ...p, purpose: e.target.value }))}>
                  {PURPOSES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select>
              </div>
              <div className="pro-field">
                <label>Location Address / Landmark</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="pro-input"
                    placeholder="Area, building, landmark..."
                    value={checkInForm.location.address}
                    onChange={(e) => setCheckInForm((p) => ({ ...p, location: { ...p.location, address: e.target.value } }))}
                  />
                  <button type="button" className="pro-btn pro-btn-ghost" onClick={() => captureGps('in')} disabled={gpsLoading}>
                    <FiNavigation /> {gpsLoading ? 'Locating...' : 'Capture GPS'}
                  </button>
                </div>
                {checkInForm.location.lat != null && (
                  <small style={{ color: '#059669' }}>
                    GPS Ready: {checkInForm.location.lat}, {checkInForm.location.lng} (±{checkInForm.location.accuracy}m)
                  </small>
                )}
              </div>
              <div className="pro-field">
                <label>Initial Notes</label>
                <textarea className="pro-textarea" rows={2} value={checkInForm.notes} onChange={(e) => setCheckInForm((p) => ({ ...p, notes: e.target.value }))} />
              </div>
              <div className="pro-actions" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowCheckIn(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-emerald"><FiPlay /> Check In Now</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCheckOut && (
        <div className="pro-modal-backdrop" onClick={() => setShowCheckOut(false)}>
          <div className="pro-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>Complete Visit &amp; Check Out</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setShowCheckOut(false)}><FiX /></button>
            </div>
            <form onSubmit={handleCheckOut} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="pro-form-grid">
                <div className="pro-field">
                  <label>Meeting Outcome</label>
                  <select className="pro-select" value={checkOutForm.outcome} onChange={(e) => setCheckOutForm((p) => ({ ...p, outcome: e.target.value }))}>
                    {OUTCOMES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>
                <div className="pro-field">
                  <label>Next Follow-up Date</label>
                  <input type="date" className="pro-input" value={checkOutForm.nextFollowUpDate} onChange={(e) => setCheckOutForm((p) => ({ ...p, nextFollowUpDate: e.target.value }))} />
                </div>
              </div>
              <div className="pro-field">
                <label>Summary &amp; Remarks</label>
                <textarea className="pro-textarea" rows={3} placeholder="Client feedback, quote discussed, next step..." value={checkOutForm.notes} onChange={(e) => setCheckOutForm((p) => ({ ...p, notes: e.target.value }))} />
              </div>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => captureGps('out')} disabled={gpsLoading} style={{ alignSelf: 'flex-start' }}>
                <FiNavigation /> {gpsLoading ? 'Capturing...' : 'Capture Check-Out GPS'}
              </button>
              <div className="pro-actions" style={{ justifyContent: 'flex-end', marginTop: 6 }}>
                <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setShowCheckOut(false)}>Cancel</button>
                <button type="submit" className="pro-btn pro-btn-primary"><FiCheckCircle /> Save Check-Out</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
