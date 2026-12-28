import { useCallback, useEffect, useState } from 'react';
import { FiBarChart2, FiPlusCircle, FiFileText, FiGlobe, FiPrinter, FiRefreshCw } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function SaasBillingHub() {
  const [tab, setTab] = useState('quotas');
  const [quotaData, setQuotaData] = useState(null);
  const [addons, setAddons] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [domainInfo, setDomainInfo] = useState({ domain: '', status: 'unconfigured', verificationToken: '' });
  const [domainInput, setDomainInput] = useState('');
  const [cnameTarget, setCnameTarget] = useState('crm.radhix.com');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, aRes, iRes, dRes] = await Promise.all([
        api.get('/saas-billing/quotas'),
        api.get('/saas-billing/addons'),
        api.get('/saas-billing/invoices'),
        api.get('/saas-billing/custom-domain'),
      ]);
      setQuotaData(qRes.data?.data || null);
      setAddons(aRes.data?.data || []);
      setInvoices(iRes.data?.data || []);
      const dom = dRes.data?.data || { domain: '', status: 'unconfigured', verificationToken: '' };
      setDomainInfo(dom);
      setDomainInput(dom.domain || '');
      if (dRes.data?.cnameTarget) setCnameTarget(dRes.data.cnameTarget);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load SaaS billing console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRequestAddon = async (packId) => {
    try {
      const res = await api.post('/saas-billing/addons/request', { packId, quantity: 1 });
      toast.success(res.data?.message || 'Add-on requested!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to request add-on.');
    }
  };

  const handleSaveDomain = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put('/saas-billing/custom-domain', { domain: domainInput });
      toast.success(res.data?.message || 'Custom domain saved!');
      setDomainInfo(res.data?.data || domainInfo);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Invalid domain name.');
    }
  };

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title">SaaS Quotas, Add-Ons &amp; GST Invoices</h1>
          <p className="pro-hero-sub">
            {quotaData ? `${quotaData.companyName} · ${quotaData.planName}` : 'Monitor live plan usage, buy add-on packs, print GST invoices & map custom domain.'}
          </p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-tabs">
        {[
          { id: 'quotas', label: 'Live Quotas', icon: <FiBarChart2 /> },
          { id: 'addons', label: 'Add-On Packs', icon: <FiPlusCircle /> },
          { id: 'invoices', label: 'GST Invoices', icon: <FiFileText /> },
          { id: 'domain', label: 'Custom Domain', icon: <FiGlobe /> },
        ].map((t) => (
          <button key={t.id} type="button" className={`pro-tab ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="pro-card pro-empty">Loading billing data...</div>
      ) : tab === 'quotas' ? (
        <div className="pro-card">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
            {(quotaData?.quotas || []).map((q) => {
              const color = q.percent >= 90 ? '#dc2626' : q.percent >= 70 ? '#d97706' : '#4f46e5';
              return (
                <div key={q.key} style={{ padding: 16, borderRadius: 14, border: '1px solid var(--border,#e2e8f0)', background: 'var(--surface,#f8fafc)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 13.5 }}>
                    <span>{q.label}</span>
                    <span style={{ color }}>{q.percent}%</span>
                  </div>
                  <div style={{ height: 10, borderRadius: 999, background: '#e2e8f0', marginTop: 10, overflow: 'hidden' }}>
                    <div style={{ width: `${q.percent}%`, height: '100%', background: color, transition: 'width .3s ease' }} />
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                    {q.used.toLocaleString('en-IN')} / {q.limit.toLocaleString('en-IN')} used
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === 'addons' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: 14 }}>
          {addons.map((a) => (
            <div key={a.id} className="pro-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 16 }}>{a.label}</div>
                <p style={{ fontSize: 13, color: '#64748b', margin: '6px 0' }}>{a.description}</p>
                <div style={{ fontSize: 22, fontWeight: 800, color: '#4f46e5' }}>{inr(a.amount)} <small style={{ fontSize: 12, color: '#64748b' }}>/{a.unit}</small></div>
              </div>
              <button type="button" className="pro-btn pro-btn-primary" onClick={() => handleRequestAddon(a.id)}>
                <FiPlusCircle /> Request Top-Up
              </button>
            </div>
          ))}
        </div>
      ) : tab === 'invoices' ? (
        <div className="pro-card">
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
            <button type="button" className="pro-btn pro-btn-ghost" onClick={() => window.print()}><FiPrinter /> Print GST Statement</button>
          </div>
          <div className="pro-table-wrap">
            <table className="pro-table">
              <thead>
                <tr><th>Invoice #</th><th>Date</th><th>Description</th><th>SAC</th><th>Taxable</th><th>GST (18%)</th><th>Total</th><th>Status</th></tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.invoiceNumber}>
                    <td style={{ fontWeight: 700 }}>{inv.invoiceNumber}</td>
                    <td>{formatDate(inv.issueDate)}</td>
                    <td>{inv.planName}</td>
                    <td>{inv.sacCode}</td>
                    <td>{inr(inv.taxableAmount)}</td>
                    <td>{inr(inv.gstAmount)}</td>
                    <td style={{ fontWeight: 800 }}>{inr(inv.total)}</td>
                    <td><span className={`pro-badge ${inv.status === 'paid' ? 'green' : 'amber'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></td>
                  </tr>
                ))}
                {!invoices.length && <tr><td colSpan={8} style={{ textAlign: 'center', color: '#64748b' }}>No subscription invoices yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="pro-card">
          <form onSubmit={handleSaveDomain} style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
            <input className="pro-input" style={{ flex: '1 1 260px' }} placeholder="crm.yourcompany.com" value={domainInput} onChange={(e) => setDomainInput(e.target.value)} required />
            <button type="submit" className="pro-btn pro-btn-primary">Save Domain</button>
          </form>
          {domainInfo.domain && (
            <div style={{ padding: 14, borderRadius: 12, background: 'var(--surface,#f8fafc)', border: '1px solid var(--border,#e2e8f0)', fontSize: 13 }}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>DNS Setup Records ({domainInfo.status.replace('_', ' ').toUpperCase()})</div>
              <div><strong>CNAME:</strong> <code>{domainInfo.domain}</code> → <code>{cnameTarget}</code></div>
              <div style={{ marginTop: 4 }}><strong>TXT Verify:</strong> <code>_radhix.{domainInfo.domain}</code> → <code>{domainInfo.verificationToken}</code></div>
              <div style={{ marginTop: 8, color: '#64748b' }}>Note: Automatic SSL issuance completes once DNS propagation finishes on your hosting/Cloudflare panel.</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
