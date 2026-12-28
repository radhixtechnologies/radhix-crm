import { useCallback, useEffect, useState } from 'react';
import { FiBookOpen, FiCopy, FiGitMerge, FiMapPin, FiPlus, FiRefreshCw, FiTag, FiTrash2 } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export default function SalesPlaybooksHub() {
  const [tab, setTab] = useState('playbooks');
  const [playbooks, setPlaybooks] = useState([]);
  const [priceBook, setPriceBook] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [territories, setTerritories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [pbForm, setPbForm] = useState({ title: '', category: 'objection', stage: 'negotiation', objectionPrompt: '', responseScript: '', maxDiscountPercent: 10 });
  const [priceForm, setPriceForm] = useState({ sku: '', name: '', category: 'Software', taxRate: 18, retailPrice: '', wholesalePrice: '', distributorPrice: '', maxDiscountPercent: 10 });
  const [terrForm, setTerrForm] = useState({ region: '', state: '', pincodePrefix: '', branchName: '', assigneeName: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pb, pr, dup, tr] = await Promise.all([
        api.get('/sales/playbooks'),
        api.get('/sales/playbooks/price-book'),
        api.get('/sales/playbooks/duplicates'),
        api.get('/sales/playbooks/territories'),
      ]);
      setPlaybooks(pb.data?.data || []);
      setPriceBook(pr.data?.data || []);
      setDuplicates(dup.data?.data || []);
      setTerritories(tr.data?.data || []);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load sales acceleration suite.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const addPlaybook = async (e) => {
    e.preventDefault();
    try {
      await api.post('/sales/playbooks', pbForm);
      toast.success('Playbook saved!');
      setPbForm({ title: '', category: 'objection', stage: 'negotiation', objectionPrompt: '', responseScript: '', maxDiscountPercent: 10 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const addPriceItem = async (e) => {
    e.preventDefault();
    try {
      await api.post('/sales/playbooks/price-book', priceForm);
      toast.success('Price book item added!');
      setPriceForm({ sku: '', name: '', category: 'Software', taxRate: 18, retailPrice: '', wholesalePrice: '', distributorPrice: '', maxDiscountPercent: 10 });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const addTerritory = async (e) => {
    e.preventDefault();
    try {
      await api.post('/sales/playbooks/territories', terrForm);
      toast.success('Territory routing rule added!');
      setTerrForm({ region: '', state: '', pincodePrefix: '', branchName: '', assigneeName: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const mergeLeads = async (primary, dup) => {
    if (!window.confirm(`Merge "${dup.name}" into "${primary.name}"? Notes and value will be combined.`)) return;
    try {
      const res = await api.post('/sales/playbooks/merge-leads', { primaryLeadId: primary._id, duplicateLeadId: dup._id });
      toast.success(res.data?.message || 'Leads merged!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Merge failed.');
    }
  };

  const deleteRow = async (url, label) => {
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
          <h1 className="pro-hero-title"><FiBookOpen style={{ color: '#4f46e5' }} /> Sales Playbooks, Price Books &amp; Dedupe</h1>
          <p className="pro-hero-sub">Objection battlecards, multi-tier pricing with discount limits, 1-click lead merger &amp; pincode routing.</p>
        </div>
        <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'playbooks' ? 'active' : ''}`} onClick={() => setTab('playbooks')}><FiBookOpen /> Playbooks ({playbooks.length})</button>
        <button type="button" className={`pro-tab ${tab === 'pricebook' ? 'active' : ''}`} onClick={() => setTab('pricebook')}><FiTag /> Price Books ({priceBook.length})</button>
        <button type="button" className={`pro-tab ${tab === 'duplicates' ? 'active' : ''}`} onClick={() => setTab('duplicates')}><FiGitMerge /> Duplicate Merger ({duplicates.length})</button>
        <button type="button" className={`pro-tab ${tab === 'territories' ? 'active' : ''}`} onClick={() => setTab('territories')}><FiMapPin /> Territories ({territories.length})</button>
      </div>

      {tab === 'playbooks' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {loading ? <div className="pro-empty">Loading playbooks...</div> : !playbooks.length ? (
              <div className="pro-empty">No objection scripts or battlecards yet. Add your first winning pitch!</div>
            ) : (
              <div style={{ display: 'grid', gap: 12 }}>
                {playbooks.map((p) => (
                  <div key={p._id} className="pro-kpi">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <div>
                        <strong>{p.title}</strong>{' '}
                        <span className="pro-badge indigo">{p.category}</span>{' '}
                        <span className="pro-badge slate">{p.stage}</span>
                      </div>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => { navigator.clipboard.writeText(p.responseScript); toast.success('Script copied!'); }}><FiCopy /></button>
                        <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => deleteRow(`/sales/playbooks/${p._id}`, p.title)}><FiTrash2 /></button>
                      </div>
                    </div>
                    {p.objectionPrompt && <div style={{ fontSize: 12, color: '#d97706', fontWeight: 600 }}>Objection: &ldquo;{p.objectionPrompt}&rdquo;</div>}
                    <div style={{ fontSize: 13, whiteSpace: 'pre-wrap' }}>{p.responseScript}</div>
                    <div style={{ fontSize: 11.5, opacity: 0.7 }}>Discount Guard Limit: max {p.maxDiscountPercent}%</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addPlaybook} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Playbook / Script</h3>
            <input className="pro-input" required placeholder="Title (e.g. Price Objection Reply) *" value={pbForm.title} onChange={(e) => setPbForm({ ...pbForm, title: e.target.value })} />
            <div className="pro-form-grid">
              <select className="pro-select" value={pbForm.category} onChange={(e) => setPbForm({ ...pbForm, category: e.target.value })}>
                <option value="objection">Objection Handler</option>
                <option value="script">Calling Script</option>
                <option value="battlecard">Competitor Battlecard</option>
                <option value="pricing_rule">Pricing / Discount Rule</option>
              </select>
              <input className="pro-input" placeholder="Stage (all / negotiation)" value={pbForm.stage} onChange={(e) => setPbForm({ ...pbForm, stage: e.target.value })} />
            </div>
            <input className="pro-input" placeholder="Client says... (e.g. Price bahut zyada hai)" value={pbForm.objectionPrompt} onChange={(e) => setPbForm({ ...pbForm, objectionPrompt: e.target.value })} />
            <textarea className="pro-textarea" required rows={4} placeholder="Winning reply script *" value={pbForm.responseScript} onChange={(e) => setPbForm({ ...pbForm, responseScript: e.target.value })} />
            <div className="pro-field"><label>Max Rep Discount Without Approval (%)</label><input type="number" className="pro-input" min="0" max="100" value={pbForm.maxDiscountPercent} onChange={(e) => setPbForm({ ...pbForm, maxDiscountPercent: e.target.value })} /></div>
            <button type="submit" className="pro-btn pro-btn-primary">Save Playbook</button>
          </form>
        </div>
      )}

      {tab === 'pricebook' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!priceBook.length ? <div className="pro-empty">No tiered price book items yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>SKU</th><th>Item</th><th>Retail</th><th>Wholesale</th><th>Distributor</th><th>Max Disc</th><th /></tr></thead>
                  <tbody>
                    {priceBook.map((it) => (
                      <tr key={it._id}>
                        <td><code>{it.sku}</code></td>
                        <td><strong>{it.name}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{it.category} · GST {it.taxRate}%</div></td>
                        <td>{inr(it.retailPrice)}</td>
                        <td>{inr(it.wholesalePrice)}</td>
                        <td>{inr(it.distributorPrice)}</td>
                        <td><span className="pro-badge amber">{it.maxDiscountPercent}%</span></td>
                        <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => deleteRow(`/sales/playbooks/price-book/${it._id}`, it.name)}><FiTrash2 /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addPriceItem} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Tiered Price Item</h3>
            <div className="pro-form-grid">
              <input className="pro-input" required placeholder="SKU *" value={priceForm.sku} onChange={(e) => setPriceForm({ ...priceForm, sku: e.target.value })} />
              <input className="pro-input" placeholder="Category" value={priceForm.category} onChange={(e) => setPriceForm({ ...priceForm, category: e.target.value })} />
            </div>
            <input className="pro-input" required placeholder="Product / Service Name *" value={priceForm.name} onChange={(e) => setPriceForm({ ...priceForm, name: e.target.value })} />
            <div className="pro-form-grid">
              <input type="number" className="pro-input" placeholder="Retail ₹" value={priceForm.retailPrice} onChange={(e) => setPriceForm({ ...priceForm, retailPrice: e.target.value })} />
              <input type="number" className="pro-input" placeholder="Wholesale ₹" value={priceForm.wholesalePrice} onChange={(e) => setPriceForm({ ...priceForm, wholesalePrice: e.target.value })} />
              <input type="number" className="pro-input" placeholder="Distributor ₹" value={priceForm.distributorPrice} onChange={(e) => setPriceForm({ ...priceForm, distributorPrice: e.target.value })} />
              <input type="number" className="pro-input" placeholder="Max Disc %" value={priceForm.maxDiscountPercent} onChange={(e) => setPriceForm({ ...priceForm, maxDiscountPercent: e.target.value })} />
            </div>
            <button type="submit" className="pro-btn pro-btn-primary">Add to Price Book</button>
          </form>
        </div>
      )}

      {tab === 'duplicates' && (
        <div className="pro-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Duplicate Lead Groups (Matched by Phone / Email)</h3>
          {!duplicates.length ? (
            <div className="pro-empty">Clean database! No duplicate active leads detected.</div>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              {duplicates.map((g) => (
                <div key={g.matchKey} className="pro-kpi" style={{ display: 'grid', gap: 10 }}>
                  <div><span className="pro-badge red">{g.count} matches</span> <code style={{ marginLeft: 8 }}>{g.matchKey}</code></div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                    {g.leads.map((l, idx) => (
                      <div key={l._id} style={{ padding: 10, border: '1px solid #cbd5e1', borderRadius: 10 }}>
                        <strong>{l.name}</strong> {idx === 0 && <span className="pro-badge green">Primary</span>}
                        <div style={{ fontSize: 12, opacity: 0.8 }}>{l.phone || '—'} · {l.email || '—'}</div>
                        <div style={{ fontSize: 11.5, opacity: 0.7 }}>Stage: {l.status} · Source: {l.source} · Value: {inr(l.estimatedValue)}</div>
                        {idx > 0 && (
                          <button type="button" className="pro-btn pro-btn-primary pro-btn-sm" style={{ marginTop: 8 }} onClick={() => mergeLeads(g.leads[0], l)}>
                            <FiGitMerge /> Merge into {g.leads[0].name}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'territories' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            {!territories.length ? <div className="pro-empty">No territory / pincode routing rules configured yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Pincode Prefix</th><th>Region / State</th><th>Branch</th><th>Owner</th><th /></tr></thead>
                  <tbody>
                    {territories.map((t) => (
                      <tr key={t._id}>
                        <td><code>{t.pincodePrefix}*</code></td>
                        <td><strong>{t.region}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{t.state || '—'}</div></td>
                        <td>{t.branchName || '—'}</td>
                        <td>{t.assigneeName}</td>
                        <td><button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => deleteRow(`/sales/playbooks/territories/${t._id}`, t.region)}><FiTrash2 /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addTerritory} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Territory Rule</h3>
            <input className="pro-input" required placeholder="Region (e.g. Mumbai West) *" value={terrForm.region} onChange={(e) => setTerrForm({ ...terrForm, region: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="State" value={terrForm.state} onChange={(e) => setTerrForm({ ...terrForm, state: e.target.value })} />
              <input className="pro-input" required placeholder="Pincode Prefix (e.g. 400) *" value={terrForm.pincodePrefix} onChange={(e) => setTerrForm({ ...terrForm, pincodePrefix: e.target.value })} />
            </div>
            <input className="pro-input" placeholder="Branch Name" value={terrForm.branchName} onChange={(e) => setTerrForm({ ...terrForm, branchName: e.target.value })} />
            <input className="pro-input" required placeholder="Assigned Rep / Manager *" value={terrForm.assigneeName} onChange={(e) => setTerrForm({ ...terrForm, assigneeName: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Save Territory Rule</button>
          </form>
        </div>
      )}
    </div>
  );
}
