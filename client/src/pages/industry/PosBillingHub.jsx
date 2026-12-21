import { useEffect, useState, useCallback } from 'react';
import {
  FiShoppingCart,
  FiPlus,
  FiMinus,
  FiTrash2,
  FiPrinter,
  FiDollarSign,
  FiRefreshCw,
  FiX,
} from 'react-icons/fi';
import { proSuiteService } from '../../services/proSuiteService';
import { toast } from '../../utils/toast';
import '../../styles/pro-suite.css';

export default function PosBillingHub() {
  const [tab, setTab] = useState('pos');
  const [catalog, setCatalog] = useState([]);
  const [store, setStore] = useState({ name: 'Radhix Store', phone: '', gstin: '', address: '', upiId: '' });
  const [orders, setOrders] = useState([]);
  const [zReport, setZReport] = useState({ todayOrders: 0, todaySales: 0, todayTax: 0, todayDiscount: 0, byPaymentMode: {} });
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [cart, setCart] = useState([]);
  const [meta, setMeta] = useState({
    businessMode: 'retail',
    tableOrRoom: '',
    customerName: 'Walk-in Customer',
    customerPhone: '',
    discount: 0,
    paymentMode: 'upi',
    applyGst: true,
    notes: '',
  });
  const [customItem, setCustomItem] = useState({ name: '', unitPrice: '', gstRate: 18 });
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [receiptMode, setReceiptMode] = useState('bill'); // 'bill' | 'kot'
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cRes, oRes] = await Promise.all([
        proSuiteService.getPosCatalog(),
        proSuiteService.getPosOrders(),
      ]);
      setCatalog(cRes.data?.catalog || []);
      if (cRes.data?.store) setStore(cRes.data.store);
      setOrders(oRes.data?.orders || []);
      if (oRes.data?.zReport) setZReport(oRes.data.zReport);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load POS catalog');
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const addToCart = (item) => {
    setCart((prev) => {
      const key = item.sourceId || item.name;
      const idx = prev.findIndex((c) => (c.sourceId || c.name) === key);
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const addCustomToCart = (e) => {
    e.preventDefault();
    if (!customItem.name.trim() || Number(customItem.unitPrice) <= 0) return;
    addToCart({
      sourceType: 'custom',
      sourceId: null,
      name: customItem.name.trim(),
      sku: '',
      unitPrice: Number(customItem.unitPrice),
      gstRate: Number(customItem.gstRate) || 0,
    });
    setCustomItem({ name: '', unitPrice: '', gstRate: 18 });
  };

  const updateQty = (idx, delta) => {
    setCart((prev) =>
      prev
        .map((c, i) => (i === idx ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = cart.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
  const discount = Math.min(subtotal, Math.max(0, Number(meta.discount) || 0));
  const ratio = subtotal > 0 ? (subtotal - discount) / subtotal : 1;
  const taxAmount = meta.applyGst
    ? Math.round(cart.reduce((s, i) => s + (i.unitPrice * i.quantity * ratio * (i.gstRate || 0)) / 100, 0) * 100) / 100
    : 0;
  const grandTotal = Math.round(Math.max(0, subtotal - discount + taxAmount));

  const handleCheckout = async () => {
    if (!cart.length) {
      toast.error('Add at least one item to bill');
      return;
    }
    setSubmitting(true);
    try {
      const res = await proSuiteService.createPosOrder({
        ...meta,
        items: cart,
      });
      const created = res.data?.order;
      setReceiptOrder(created);
      setReceiptMode('bill');
      setCart([]);
      setMeta((p) => ({ ...p, discount: 0, customerName: 'Walk-in Customer', customerPhone: '', tableOrRoom: '' }));
      toast.success(`Bill ${created?.receiptNumber} generated!`);
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVoid = async (id) => {
    try {
      await proSuiteService.voidPosOrder(id);
      toast.success('Order voided');
      loadData();
    } catch {
      toast.error('Could not void order');
    }
  };

  const filteredCatalog = catalog.filter((item) => {
    const matchSource = sourceFilter === 'all' || item.sourceType === sourceFilter;
    const q = search.trim().toLowerCase();
    const matchSearch = !q || item.name.toLowerCase().includes(q) || (item.sku || '').toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q);
    return matchSource && matchSearch;
  });

  return (
    <div className="pro-page">
      <div className="pro-hero">
        <div>
          <h1 className="pro-hero-title"><FiShoppingCart style={{ color: '#0d9488' }} /> Universal POS &amp; Thermal Billing</h1>
          <p className="pro-hero-sub">Fast counter checkout for Retail, Restaurant (KOT), Salon &amp; Clinic with 80mm thermal receipt &amp; daily Z-report.</p>
        </div>
        <div className="pro-actions">
          <button type="button" className="pro-btn pro-btn-ghost" onClick={loadData}>
            <FiRefreshCw /> Sync Catalog
          </button>
        </div>
      </div>

      <div className="pro-kpi-grid">
        <div className="pro-kpi">
          <div className="pro-kpi-label"><FiDollarSign /> Today&apos;s POS Sales</div>
          <div className="pro-kpi-val" style={{ color: '#059669' }}>₹{zReport.todaySales.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">{zReport.todayOrders} bills settled today</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">GST Collected Today</div>
          <div className="pro-kpi-val">₹{zReport.todayTax.toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Discounts: ₹{zReport.todayDiscount.toLocaleString('en-IN')}</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">UPI / Card Today</div>
          <div className="pro-kpi-val">₹{Math.round((zReport.byPaymentMode?.upi || 0) + (zReport.byPaymentMode?.card || 0)).toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Digital collections</div>
        </div>
        <div className="pro-kpi">
          <div className="pro-kpi-label">Cash in Drawer</div>
          <div className="pro-kpi-val">₹{Math.round(zReport.byPaymentMode?.cash || 0).toLocaleString('en-IN')}</div>
          <div className="pro-kpi-sub">Expected cash total</div>
        </div>
      </div>

      <div className="pro-tabs">
        <button type="button" className={`pro-tab ${tab === 'pos' ? 'active' : ''}`} onClick={() => setTab('pos')}>
          <FiShoppingCart /> Billing Counter
        </button>
        <button type="button" className={`pro-tab ${tab === 'orders' ? 'active' : ''}`} onClick={() => setTab('orders')}>
          Daily Orders &amp; Z-Report ({orders.length})
        </button>
      </div>

      {tab === 'pos' && (
        <div className="pro-grid-main-side">
          <div className="pro-card">
            <div className="pro-form-grid" style={{ marginBottom: 12 }}>
              <input
                className="pro-input"
                placeholder="Search item name, SKU, barcode..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select className="pro-select" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                <option value="all">All Catalogs ({catalog.length})</option>
                <option value="retail">Retail Products</option>
                <option value="restaurant">Restaurant Menu</option>
                <option value="salon">Salon Services</option>
                <option value="inventory">Inventory Items</option>
              </select>
            </div>

            <form onSubmit={addCustomToCart} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #e2e8f0' }}>
              <input className="pro-input" style={{ flex: '2 1 160px' }} placeholder="Quick custom item / service" value={customItem.name} onChange={(e) => setCustomItem((p) => ({ ...p, name: e.target.value }))} />
              <input type="number" className="pro-input" style={{ flex: '1 1 90px' }} placeholder="Price ₹" value={customItem.unitPrice} onChange={(e) => setCustomItem((p) => ({ ...p, unitPrice: e.target.value }))} />
              <input type="number" className="pro-input" style={{ width: 82 }} placeholder="GST %" value={customItem.gstRate} onChange={(e) => setCustomItem((p) => ({ ...p, gstRate: e.target.value }))} />
              <button type="submit" className="pro-btn pro-btn-ghost"><FiPlus /> Add</button>
            </form>

            {filteredCatalog.length === 0 ? (
              <div className="pro-empty">No matching catalog items yet. Add products in Retail/Restaurant/Salon or use the quick item bar above.</div>
            ) : (
              <div className="pos-catalog-grid">
                {filteredCatalog.map((item) => (
                  <button
                    key={`${item.sourceType}-${item.sourceId}`}
                    type="button"
                    className="pos-item-card"
                    onClick={() => addToCart(item)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span className="pro-badge slate">{item.sourceType}</span>
                      {item.stockQuantity != null && (
                        <small style={{ color: item.stockQuantity <= 5 ? '#dc2626' : '#64748b' }}>Qty: {item.stockQuantity}</small>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>{item.name}</div>
                    <div style={{ fontWeight: 800, color: '#0d9488', fontSize: 15 }}>₹{item.unitPrice.toLocaleString('en-IN')}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pro-card">
            <h3 style={{ margin: '0 0 12px', fontSize: 16 }}>Current Cart ({cart.reduce((s, i) => s + i.quantity, 0)})</h3>
            <div className="pro-form-grid" style={{ marginBottom: 12 }}>
              <input className="pro-input" placeholder="Customer name" value={meta.customerName} onChange={(e) => setMeta((p) => ({ ...p, customerName: e.target.value }))} />
              <input className="pro-input" placeholder="Phone (optional)" value={meta.customerPhone} onChange={(e) => setMeta((p) => ({ ...p, customerPhone: e.target.value }))} />
              <input className="pro-input" placeholder="Table / Chair / Token #" value={meta.tableOrRoom} onChange={(e) => setMeta((p) => ({ ...p, tableOrRoom: e.target.value }))} />
              <select className="pro-select" value={meta.paymentMode} onChange={(e) => setMeta((p) => ({ ...p, paymentMode: e.target.value }))}>
                <option value="upi">UPI / QR</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="split">Split</option>
              </select>
            </div>

            {cart.length === 0 ? (
              <div className="pro-empty" style={{ padding: '20px 10px' }}>Tap items from catalog to build the bill.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
                {cart.map((c, idx) => (
                  <div key={idx} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', background: '#f8fafc', borderRadius: 10 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: 13 }}>{c.name}</div>
                      <small style={{ color: '#64748b' }}>₹{c.unitPrice} · GST {c.gstRate}%</small>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => updateQty(idx, -1)}><FiMinus /></button>
                      <strong style={{ minWidth: 22, textAlign: 'center' }}>{c.quantity}</strong>
                      <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => updateQty(idx, 1)}><FiPlus /></button>
                      <button type="button" className="pro-btn pro-btn-danger pro-btn-sm" onClick={() => setCart((p) => p.filter((_, i) => i !== idx))}><FiTrash2 /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13.5 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span><strong>₹{subtotal.toFixed(2)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Discount (₹)</span>
                <input type="number" className="pro-input" style={{ width: 95, padding: '5px 8px' }} min={0} value={meta.discount} onChange={(e) => setMeta((p) => ({ ...p, discount: e.target.value }))} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input type="checkbox" checked={meta.applyGst} onChange={(e) => setMeta((p) => ({ ...p, applyGst: e.target.checked }))} />
                  GST (CGST + SGST)
                </label>
                <strong>₹{taxAmount.toFixed(2)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>
                <span>Grand Total</span><span style={{ color: '#059669' }}>₹{grandTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <button
              type="button"
              className="pro-btn pro-btn-emerald"
              style={{ width: '100%', marginTop: 14, padding: '12px' }}
              onClick={handleCheckout}
              disabled={submitting || !cart.length}
            >
              <FiPrinter /> {submitting ? 'Generating...' : `Settle & Print Thermal Bill (₹${grandTotal.toLocaleString('en-IN')})`}
            </button>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="pro-card">
          {orders.length === 0 ? (
            <div className="pro-empty">No POS bills generated yet.</div>
          ) : (
            <div className="pro-table-wrap">
              <table className="pro-table">
                <thead>
                  <tr>
                    <th>Receipt #</th>
                    <th>Time</th>
                    <th>Customer</th>
                    <th>Items</th>
                    <th>Payment</th>
                    <th>Total</th>
                    <th>Status</th>
                    <th>Print</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o._id}>
                      <td><strong>{o.receiptNumber}</strong></td>
                      <td>{new Date(o.createdAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                      <td>{o.customerName}{o.tableOrRoom ? ` (${o.tableOrRoom})` : ''}</td>
                      <td>{o.items?.length || 0}</td>
                      <td><span className="pro-badge sky">{o.paymentMode}</span></td>
                      <td><strong>₹{o.grandTotal.toLocaleString('en-IN')}</strong></td>
                      <td><span className={`pro-badge ${o.status === 'paid' ? 'green' : 'red'}`}>{o.status}</span></td>
                      <td>
                        <div className="pro-actions" style={{ gap: 6 }}>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => { setReceiptOrder(o); setReceiptMode('bill'); }}>
                            <FiPrinter /> Bill
                          </button>
                          <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => { setReceiptOrder(o); setReceiptMode('kot'); }}>
                            KOT
                          </button>
                          {o.status === 'paid' && (
                            <button type="button" className="pro-btn pro-btn-danger pro-btn-sm" onClick={() => handleVoid(o._id)}>Void</button>
                          )}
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

      {receiptOrder && (
        <div className="pro-modal-backdrop" onClick={() => setReceiptOrder(null)}>
          <div className="pro-modal" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
            <div className="pro-modal-head">
              <h3>{receiptMode === 'kot' ? 'Kitchen Order Ticket (KOT)' : '80mm Thermal Receipt'}</h3>
              <button type="button" className="pro-btn pro-btn-ghost pro-btn-sm" onClick={() => setReceiptOrder(null)}><FiX /></button>
            </div>
            <div className="thermal-receipt printable-area">
              <div style={{ textAlign: 'center', fontWeight: 700, fontSize: 15 }}>{store.name}</div>
              {receiptMode === 'bill' && (
                <>
                  {store.address && <div style={{ textAlign: 'center' }}>{store.address}</div>}
                  {store.phone && <div style={{ textAlign: 'center' }}>Ph: {store.phone}</div>}
                  {store.gstin && <div style={{ textAlign: 'center' }}>GSTIN: {store.gstin}</div>}
                </>
              )}
              <hr />
              <div><strong>{receiptMode === 'kot' ? 'KOT' : 'Bill'}:</strong> {receiptOrder.receiptNumber}</div>
              <div><strong>Date:</strong> {new Date(receiptOrder.createdAt).toLocaleString('en-IN')}</div>
              <div><strong>Cust:</strong> {receiptOrder.customerName}</div>
              {receiptOrder.tableOrRoom && <div><strong>Table/Ref:</strong> {receiptOrder.tableOrRoom}</div>}
              <hr />
              {(receiptOrder.items || []).map((i, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span>{i.quantity}× {i.name}</span>
                  {receiptMode === 'bill' && <span>₹{Number(i.lineTotal).toFixed(0)}</span>}
                </div>
              ))}
              {receiptMode === 'bill' && (
                <>
                  <hr />
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>₹{Number(receiptOrder.subtotal).toFixed(2)}</span></div>
                  {receiptOrder.discount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Discount</span><span>-₹{Number(receiptOrder.discount).toFixed(2)}</span></div>}
                  {receiptOrder.taxAmount > 0 && <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>GST</span><span>₹{Number(receiptOrder.taxAmount).toFixed(2)}</span></div>}
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 14, marginTop: 4 }}>
                    <span>TOTAL</span><span>₹{Number(receiptOrder.grandTotal).toLocaleString('en-IN')}</span>
                  </div>
                  <div style={{ textAlign: 'center', marginTop: 8 }}>Paid via {String(receiptOrder.paymentMode || '').toUpperCase()}</div>
                  <div style={{ textAlign: 'center', marginTop: 6 }}>Thank you! Visit Again.</div>
                </>
              )}
            </div>
            <div className="pro-actions" style={{ justifyContent: 'center', marginTop: 14 }}>
              <button type="button" className="pro-btn pro-btn-primary" onClick={() => window.print()}>
                <FiPrinter /> Print Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
