import { useState } from 'react';
import { FiDownload, FiDatabase, FiTrash2, FiPercent } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function DataCenterPage() {
  const [exporting, setExporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [calc, setCalc] = useState({ currentMonthly: 1999, newMonthly: 4999, daysRemaining: 15, cycleDays: 30 });

  const prorationDiff = Number(calc.newMonthly || 0) - Number(calc.currentMonthly || 0);
  const safeDays = Math.max(0, Math.min(Number(calc.cycleDays) || 30, Number(calc.daysRemaining) || 0));
  const proratedSubtotal = Math.round(((prorationDiff / (Number(calc.cycleDays) || 30)) * safeDays) * 100) / 100;
  const gst = proratedSubtotal > 0 ? Math.round(proratedSubtotal * 0.18 * 100) / 100 : 0;
  const totalDue = Math.round((proratedSubtotal + gst) * 100) / 100;

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.get('/data-center/export', { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `radhix-crm-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Full workspace backup JSON downloaded!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to export workspace data.');
    } finally {
      setExporting(false);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const res = await api.post('/data-center/seed-demo');
      toast.success(res.data?.message || 'Demo data loaded!');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load demo data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleCleanup = async () => {
    if (!window.confirm('Remove ALL [DEMO]-tagged sample records from your workspace? Real records will NOT be touched.')) return;
    setCleaning(true);
    try {
      const res = await api.delete('/data-center/cleanup-demo');
      toast.success(res.data?.message || 'Demo records cleaned up.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Cleanup failed.');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiDatabase /> Data Export, Demo Seeder &amp; Proration</h1>
          <p className="pro-hero-sub">1-click DPDP workspace export, safe [DEMO] sample loader/cleaner &amp; mid-month upgrade cost estimator.</p>
        </div>
      </div>

      <div className="pro-grid-2" style={{ marginBottom: 16 }}>
        <div className="pro-card" style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}><FiDownload /> 1-Click Full Tenant Data Export</h2>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.8 }}>
            Download a clean JSON archive of your tenant&apos;s Leads, Deals, Clients, Contacts, Invoices, Expenses &amp; Tickets. Passwords &amp; API secrets are never included.
          </p>
          <div>
            <button type="button" className="pro-btn pro-btn-primary" disabled={exporting} onClick={handleExport}>
              <FiDownload /> {exporting ? 'Preparing Archive...' : 'Download Workspace JSON'}
            </button>
          </div>
        </div>

        <div className="pro-card" style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}><FiDatabase /> Trial Sample Demo Data</h2>
          <p style={{ margin: 0, fontSize: 13.5, opacity: 0.8 }}>
            Great for demos &amp; new trials: inserts clearly prefixed <code>[DEMO]</code> sample leads, clients, deals &amp; follow-up. Remove cleanly anytime in 1 click.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button type="button" className="pro-btn pro-btn-emerald" disabled={seeding} onClick={handleSeed}>
              <FiDatabase /> {seeding ? 'Loading...' : 'Load Sample Demo Data'}
            </button>
            <button type="button" className="pro-btn pro-btn-danger" disabled={cleaning} onClick={handleCleanup}>
              <FiTrash2 /> {cleaning ? 'Cleaning...' : 'Remove [DEMO] Data'}
            </button>
          </div>
        </div>
      </div>

      <div className="pro-card">
        <h2 style={{ margin: '0 0 12px', fontSize: 16 }}><FiPercent /> Mid-Month Plan / Seat Proration Calculator</h2>
        <div className="pro-form-grid">
          <label className="pro-field">Current Plan (₹/mo)<input className="pro-input" type="number" min="0" value={calc.currentMonthly} onChange={(e) => setCalc({ ...calc, currentMonthly: e.target.value })} /></label>
          <label className="pro-field">New Plan (₹/mo)<input className="pro-input" type="number" min="0" value={calc.newMonthly} onChange={(e) => setCalc({ ...calc, newMonthly: e.target.value })} /></label>
          <label className="pro-field">Days Remaining<input className="pro-input" type="number" min="0" max="31" value={calc.daysRemaining} onChange={(e) => setCalc({ ...calc, daysRemaining: e.target.value })} /></label>
          <label className="pro-field">Cycle Days<input className="pro-input" type="number" min="28" max="31" value={calc.cycleDays} onChange={(e) => setCalc({ ...calc, cycleDays: e.target.value })} /></label>
        </div>
        <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: 'rgba(79,70,229,0.08)', display: 'flex', flexWrap: 'wrap', gap: 18, fontSize: 14 }}>
          <span>Prorated Subtotal: <strong>{inr(proratedSubtotal)}</strong></span>
          <span>GST (18%): <strong>{inr(gst)}</strong></span>
          <span>Estimated Due Today: <strong style={{ color: '#4f46e5' }}>{inr(totalDue)}</strong></span>
        </div>
      </div>
    </div>
  );
}
