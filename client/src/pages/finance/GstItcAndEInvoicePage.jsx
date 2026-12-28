import { useCallback, useEffect, useState } from 'react';
import { FiDownload, FiCheck, FiPlus, FiTrash2, FiRefreshCw, FiFileText, FiDollarSign, FiCopy } from 'react-icons/fi';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { formatDate } from '../../utils/format';
import '../../styles/pro-suite.css';

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

export default function GstItcAndEInvoicePage() {
  const [tab, setTab] = useState('gstr3b');
  const [month, setMonth] = useState('');
  const [overview, setOverview] = useState({ summary: {}, invoices: [], vendorBills: [], company: {} });
  const [petty, setPetty] = useState({ entries: [], summary: { balance: 0, openAdvances: 0, totalExpenses: 0 } });
  const [loading, setLoading] = useState(true);
  const [editingInv, setEditingInv] = useState(null);
  const [eInvForm, setEInvForm] = useState({ irnNo: '', ackNo: '', ackDate: '', ewayBillNo: '', transport: '', vehicleNo: '' });
  const [pcForm, setPcForm] = useState({ entryType: 'advance', staffName: '', category: 'Travel', amount: '', receiptRef: '', notes: '' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [gRes, pRes] = await Promise.all([
        api.get('/finance/gst-itc/summary', { params: month ? { month } : {} }),
        api.get('/finance/gst-itc/petty-cash'),
      ]);
      if (gRes.data?.data) setOverview(gRes.data.data);
      if (pRes.data?.data) setPetty(pRes.data.data);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load GST / Petty Cash hub.');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const downloadGstr3b = async () => {
    try {
      const res = await api.get('/finance/gst-itc/gstr3b/json', { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([res.data], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `GSTR3B_${month || new Date().toISOString().slice(0, 7)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('GSTR-3B JSON downloaded!');
    } catch {
      toast.error('Export failed.');
    }
  };

  const copyPayload = async (inv) => {
    try {
      const res = await api.get(`/finance/gst-itc/invoices/${inv._id}/einvoice-payload`);
      await navigator.clipboard.writeText(JSON.stringify(res.data?.data || {}, null, 2));
      toast.success(`IRP e-Invoice JSON copied for ${inv.invoiceNumber}!`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not generate payload.');
    }
  };

  const saveEInvoice = async (e) => {
    e.preventDefault();
    try {
      await api.patch(`/finance/gst-itc/invoices/${editingInv._id}/einvoice`, eInvForm);
      toast.success('e-Invoice / e-Way details saved!');
      setEditingInv(null);
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Save failed.');
    }
  };

  const addPettyCash = async (e) => {
    e.preventDefault();
    try {
      await api.post('/finance/gst-itc/petty-cash', { ...pcForm, amount: Number(pcForm.amount) });
      toast.success('Petty cash entry added!');
      setPcForm({ entryType: 'advance', staffName: '', category: 'Travel', amount: '', receiptRef: '', notes: '' });
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to record entry.');
    }
  };

  const settleEntry = async (id) => {
    try {
      await api.patch(`/finance/gst-itc/petty-cash/${id}/settle`);
      toast.success('Advance settled!');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Update failed.');
    }
  };

  const deleteEntry = async (id) => {
    if (!window.confirm('Delete this petty cash entry?')) return;
    try {
      await api.delete(`/finance/gst-itc/petty-cash/${id}`);
      toast.success('Entry deleted.');
      load();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    }
  };

  const s = overview.summary || {};

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiFileText style={{ color: '#4f46e5' }} /> GSTR-3B, e-Invoice &amp; Petty Cash</h1>
          <p className="pro-hero-sub">Input Tax Credit (ITC) vs Output GST, IRN / e-Way Bill payloads, and staff imprest cash register.</p>
        </div>
        <div className="pro-actions">
          <input type="month" className="pro-input" style={{ width: 'auto' }} value={month} onChange={(e) => setMonth(e.target.value)} />
          <button type="button" className="pro-btn pro-btn-ghost" onClick={load}><FiRefreshCw /> Refresh</button>
          <button type="button" className="pro-btn pro-btn-primary" onClick={downloadGstr3b}><FiDownload /> GSTR-3B JSON</button>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'gstr3b' ? 'active' : ''}`} onClick={() => setTab('gstr3b')}>GSTR-3B &amp; ITC Summary</button>
        <button type="button" className={`pro-tab ${tab === 'einvoice' ? 'active' : ''}`} onClick={() => setTab('einvoice')}>e-Invoice &amp; e-Way Bill</button>
        <button type="button" className={`pro-tab ${tab === 'petty' ? 'active' : ''}`} onClick={() => setTab('petty')}>Petty Cash &amp; Advances</button>
      </div>

      {tab === 'gstr3b' && (
        <>
          <div className="pro-kpi-grid">
            <div className="pro-kpi"><div className="pro-kpi-label">Output GST (Sales)</div><div className="pro-kpi-val" style={{ color: '#d97706' }}>{inr(s.totalOutputGst)}</div><div className="pro-kpi-sub">{s.salesCount || 0} invoices · Taxable {inr(s.outputTaxable)}</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">Eligible ITC (Purchases)</div><div className="pro-kpi-val" style={{ color: '#059669' }}>{inr(s.totalItc)}</div><div className="pro-kpi-sub">{s.purchaseCount || 0} vendor bills</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">Net GST Payable</div><div className="pro-kpi-val" style={{ color: '#dc2626' }}>{inr(s.netPayable)}</div><div className="pro-kpi-sub">Excess ITC credit: {inr(s.excessItcCredit)}</div></div>
            <div className="pro-kpi"><div className="pro-kpi-label">TDS Deducted (Bills)</div><div className="pro-kpi-val" style={{ color: '#4f46e5' }}>{inr(s.totalTds)}</div><div className="pro-kpi-sub">Ready for Form 26Q</div></div>
          </div>

          <div className="pro-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Purchase Bills Contributing to ITC</h3>
            {loading ? <div className="pro-empty">Loading GST summary...</div> : !overview.vendorBills.length ? (
              <div className="pro-empty">No vendor bills recorded yet. Add bills in Vendor Payables to claim ITC.</div>
            ) : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Bill #</th><th>Vendor</th><th>Date</th><th>Taxable</th><th>GST (ITC)</th><th>TDS</th><th>Status</th></tr></thead>
                  <tbody>
                    {overview.vendorBills.map((b) => (
                      <tr key={b._id}>
                        <td><strong>{b.billNumber}</strong></td>
                        <td>{b.vendorName}</td>
                        <td>{formatDate(b.billDate)}</td>
                        <td>{inr(b.baseAmount)}</td>
                        <td style={{ color: '#059669', fontWeight: 700 }}>{inr(b.gstAmount)}</td>
                        <td>{inr(b.tdsAmount)} <small>({b.tdsRate}%)</small></td>
                        <td><span className={`pro-badge ${b.status === 'paid' ? 'green' : 'amber'}`}>{b.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'einvoice' && (
        <div className="pro-card">
          <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>IRN / e-Way Bill Compliance Tracker</h3>
          {loading ? <div className="pro-empty">Loading invoices...</div> : !overview.invoices.length ? (
            <div className="pro-empty">No invoices available.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead><tr><th>Invoice</th><th>Buyer</th><th>Total</th><th>IRN Status</th><th>e-Way Bill</th><th>Actions</th></tr></thead>
                <tbody>
                  {overview.invoices.map((inv) => (
                    <tr key={inv._id}>
                      <td><strong>{inv.invoiceNumber}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{formatDate(inv.issueDate)}</div></td>
                      <td>{inv.billedTo?.name || inv.client?.company || inv.client?.name || 'Client'}</td>
                      <td><strong>{inr(inv.total)}</strong></td>
                      <td>
                        {inv.gstDetails?.irnNo
                          ? <span className="pro-badge green">IRN Recorded</span>
                          : <span className="pro-badge slate">Pending</span>}
                      </td>
                      <td>{inv.gstDetails?.ewayBillNo || '—'}</td>
                      <td>
                        <div className="pro-actions" style={{ gap: 6 }}>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => copyPayload(inv)}><FiCopy /> JSON</button>
                          <button
                            type="button"
                            className="pro-btn pro-btn-primary pro-btn-sm"
                            onClick={() => {
                              setEditingInv(inv);
                              setEInvForm({
                                irnNo: inv.gstDetails?.irnNo || '',
                                ackNo: inv.gstDetails?.ackNo || '',
                                ackDate: inv.gstDetails?.ackDate || '',
                                ewayBillNo: inv.gstDetails?.ewayBillNo || '',
                                transport: inv.gstDetails?.transport || '',
                                vehicleNo: inv.gstDetails?.vehicleNo || '',
                              });
                            }}
                          >
                            Update IRN / EWB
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
      )}

      {tab === 'petty' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            <div className="pro-kpi-grid" style={{ marginBottom: 14 }}>
              <div className="pro-kpi"><div className="pro-kpi-label"><FiDollarSign /> Cash Balance</div><div className="pro-kpi-val">{inr(petty.summary.balance)}</div></div>
              <div className="pro-kpi"><div className="pro-kpi-label">Open Advances</div><div className="pro-kpi-val" style={{ color: '#d97706' }}>{inr(petty.summary.openAdvances)}</div></div>
              <div className="pro-kpi"><div className="pro-kpi-label">Total Expenses</div><div className="pro-kpi-val" style={{ color: '#dc2626' }}>{inr(petty.summary.totalExpenses)}</div></div>
            </div>
            {!petty.entries.length ? <div className="pro-empty">No petty cash entries yet.</div> : (
              <div className="pro-table-wrap">
                <table className="pro-table">
                  <thead><tr><th>Date</th><th>Type</th><th>Staff</th><th>Category</th><th>Amount</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {petty.entries.map((en) => (
                      <tr key={en._id}>
                        <td>{formatDate(en.entryDate)}</td>
                        <td><span className={`pro-badge ${en.entryType === 'replenish' || en.entryType === 'settlement' ? 'green' : 'amber'}`}>{en.entryType}</span></td>
                        <td><strong>{en.staffName}</strong><div style={{ fontSize: 11.5, opacity: 0.7 }}>{en.receiptRef || en.notes || '—'}</div></td>
                        <td>{en.category}</td>
                        <td><strong>{inr(en.amount)}</strong></td>
                        <td><span className={`pro-badge ${en.status === 'settled' ? 'green' : 'red'}`}>{en.status}</span></td>
                        <td>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            {en.status === 'open' && (
                              <button type="button" className="pro-btn pro-btn-emerald pro-btn-sm" onClick={() => settleEntry(en._id)}><FiCheck /></button>
                            )}
                            <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" style={{ color: '#dc2626' }} onClick={() => deleteEntry(en._id)}><FiTrash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <form className="pro-card" onSubmit={addPettyCash} style={{ display: 'grid', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}><FiPlus /> Add Petty Cash Entry</h3>
            <select className="pro-select" value={pcForm.entryType} onChange={(e) => setPcForm({ ...pcForm, entryType: e.target.value })}>
              <option value="advance">Staff Advance Given</option>
              <option value="expense">Petty Cash Expense</option>
              <option value="replenish">Cash Box Replenish (+)</option>
              <option value="settlement">Advance Return / Settlement (+)</option>
            </select>
            <input className="pro-input" required placeholder="Staff Name *" value={pcForm.staffName} onChange={(e) => setPcForm({ ...pcForm, staffName: e.target.value })} />
            <input className="pro-input" placeholder="Category (Travel, Tea, Courier...)" value={pcForm.category} onChange={(e) => setPcForm({ ...pcForm, category: e.target.value })} />
            <input className="pro-input" required type="number" min="1" step="0.01" placeholder="Amount (₹) *" value={pcForm.amount} onChange={(e) => setPcForm({ ...pcForm, amount: e.target.value })} />
            <input className="pro-input" placeholder="Voucher / Receipt Ref" value={pcForm.receiptRef} onChange={(e) => setPcForm({ ...pcForm, receiptRef: e.target.value })} />
            <textarea className="pro-textarea" rows={2} placeholder="Notes" value={pcForm.notes} onChange={(e) => setPcForm({ ...pcForm, notes: e.target.value })} />
            <button type="submit" className="pro-btn pro-btn-primary">Record Entry</button>
          </form>
        </div>
      )}

      {editingInv && (
        <div className="pro-modal-backdrop" onClick={() => setEditingInv(null)}>
          <form className="pro-modal" onClick={(e) => e.stopPropagation()} onSubmit={saveEInvoice} style={{ display: 'grid', gap: 12 }}>
            <div className="pro-modal-head"><h3>Update IRN / e-Way — {editingInv.invoiceNumber}</h3></div>
            <input className="pro-input" placeholder="IRP IRN Number (64-char hash)" value={eInvForm.irnNo} onChange={(e) => setEInvForm({ ...eInvForm, irnNo: e.target.value })} />
            <div className="pro-form-grid">
              <input className="pro-input" placeholder="Ack Number" value={eInvForm.ackNo} onChange={(e) => setEInvForm({ ...eInvForm, ackNo: e.target.value })} />
              <input className="pro-input" placeholder="Ack Date (DD-MM-YYYY)" value={eInvForm.ackDate} onChange={(e) => setEInvForm({ ...eInvForm, ackDate: e.target.value })} />
              <input className="pro-input" placeholder="e-Way Bill Number" value={eInvForm.ewayBillNo} onChange={(e) => setEInvForm({ ...eInvForm, ewayBillNo: e.target.value })} />
              <input className="pro-input" placeholder="Transporter Name" value={eInvForm.transport} onChange={(e) => setEInvForm({ ...eInvForm, transport: e.target.value })} />
            </div>
            <input className="pro-input" placeholder="Vehicle Number (e.g. MH12AB1234)" value={eInvForm.vehicleNo} onChange={(e) => setEInvForm({ ...eInvForm, vehicleNo: e.target.value })} />
            <div className="pro-actions" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="pro-btn pro-btn-ghost" onClick={() => setEditingInv(null)}>Cancel</button>
              <button type="submit" className="pro-btn pro-btn-primary">Save Details</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
