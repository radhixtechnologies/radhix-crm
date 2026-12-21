import { useCallback, useState, useEffect } from 'react';
import {
  FiPlus,
  FiTrash2,
  FiX,
  FiCheck,
  FiFileText,
  FiUser,
  FiLayers,
  FiDollarSign,
  FiEye,
  FiEdit3,
  FiRefreshCw,
} from 'react-icons/fi';
import { salesService } from '../../services/salesService';
import { formatCurrency, formatDate } from '../../utils/format';
import { toast } from '../../utils/toast';
import './QuotationBuilder.css';

const QuotationForm = ({ quotation, onSubmit, onCancel }) => {
  const [loading, setLoading] = useState(false);
  const [clients, setClients] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [deals, setDeals] = useState([]);
  const [mobilePreview, setMobilePreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [isCustomClient, setIsCustomClient] = useState(Boolean(quotation?.customClientDetails?.name));

  const [formData, setFormData] = useState({
    quotationName: quotation?.quotationName || '',
    client: quotation?.client?._id || quotation?.client || '',
    contact: quotation?.contact?._id || quotation?.contact || '',
    deal: quotation?.deal?._id || quotation?.deal || '',
    customClientDetails: {
      name: quotation?.customClientDetails?.name || '',
      company: quotation?.customClientDetails?.company || '',
      email: quotation?.customClientDetails?.email || '',
      phone: quotation?.customClientDetails?.phone || '',
      address: quotation?.customClientDetails?.address || '',
    },
    quotationDate: quotation?.quotationDate
      ? new Date(quotation.quotationDate).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0],
    priceValidUntil: quotation?.priceValidUntil
      ? new Date(quotation.priceValidUntil).toISOString().split('T')[0]
      : new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
    currency: quotation?.currency || 'INR',
    status: quotation?.status || 'draft',
    deliverables: quotation?.deliverables?.length
      ? quotation.deliverables
      : [{ name: '', description: '', customTimelineText: '' }],
    extraRequirements: quotation?.extraRequirements || [],
    items: quotation?.items?.length
      ? quotation.items
      : [{ itemName: '', description: '', quantity: 1, unitPrice: 0, discount: 0 }],
    customFields: quotation?.customFields || [],
    discountType: quotation?.discountType || 'none',
    discountValue: quotation?.discountValue || 0,
    taxRate: quotation?.taxRate ?? 18,
    taxInclusive: Boolean(quotation?.taxInclusive),
    paymentTerms: quotation?.paymentTerms || '50% advance to kick off the project, 50% upon delivery.',
    deliveryTimeline: quotation?.deliveryTimeline || '',
    notes: quotation?.notes || '',
  });

  const [calculations, setCalculations] = useState({
    subtotal: 0,
    totalDiscount: 0,
    taxAmount: 0,
    grandTotal: 0,
  });

  const fetchInitialData = useCallback(async () => {
    try {
      const [clientsRes, dealsRes] = await Promise.all([
        salesService.getClients({ limit: 200 }),
        salesService.getDeals({ limit: 200 }),
      ]);
      setClients(Array.isArray(clientsRes.data?.data) ? clientsRes.data.data : []);
      setDeals(Array.isArray(dealsRes.data?.data) ? dealsRes.data.data : []);
    } catch (error) {
      console.error('Error loading quotation options:', error);
    }
  }, []);

  useEffect(() => {
    fetchInitialData();
  }, [fetchInitialData]);

  useEffect(() => {
    let cancelled = false;
    setContacts([]);
    if (!formData.client || isCustomClient) return;
    salesService
      .getContacts({ client: formData.client, limit: 100 })
      .then((res) => {
        const list = res.data?.data?.contacts || res.data?.data || [];
        if (!cancelled) setContacts(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!cancelled) setContacts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [formData.client, isCustomClient]);

  const calculateTotals = useCallback(() => {
    let subtotal = 0;
    let lineItemDiscount = 0;
    formData.items.forEach((item) => {
      const lineGross = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
      subtotal += lineGross;
      lineItemDiscount += (lineGross * (parseFloat(item.discount) || 0)) / 100;
    });
    let totalDiscount = lineItemDiscount;
    if (formData.discountType === 'percentage') {
      totalDiscount += ((subtotal - lineItemDiscount) * (parseFloat(formData.discountValue) || 0)) / 100;
    } else if (formData.discountType === 'fixed') {
      totalDiscount += parseFloat(formData.discountValue) || 0;
    }
    const taxableAmount = Math.max(0, subtotal - totalDiscount);
    const rate = parseFloat(formData.taxRate) || 0;
    const taxAmount = !formData.taxInclusive
      ? (taxableAmount * rate) / 100
      : taxableAmount - taxableAmount / (1 + rate / 100);
    const grandTotal = formData.taxInclusive ? taxableAmount : taxableAmount + taxAmount;
    setCalculations({ subtotal, totalDiscount, taxAmount, grandTotal });
  }, [formData.discountType, formData.discountValue, formData.items, formData.taxInclusive, formData.taxRate]);

  useEffect(() => {
    calculateTotals();
  }, [calculateTotals]);

  const handleChange = (field, value) => setFormData((prev) => ({ ...prev, [field]: value }));

  const handleCustomClientChange = (field, value) => {
    setFormData((prev) => ({
      ...prev,
      customClientDetails: { ...prev.customClientDetails, [field]: value },
    }));
  };

  const handleDealChange = (dealId) => {
    const deal = deals.find((d) => d._id === dealId);
    if (deal) {
      const dealLabel = deal.title || deal.name || '';
      const linkedClientId = deal.client?._id || deal.client || '';
      setFormData((prev) => ({
        ...prev,
        deal: dealId,
        client: !isCustomClient && linkedClientId ? linkedClientId : prev.client,
        quotationName: prev.quotationName || (dealLabel ? `Quote for ${dealLabel}` : ''),
      }));
    } else {
      handleChange('deal', dealId);
    }
  };

  const syncDeliverablesToItems = () => {
    const validDeliverables = formData.deliverables.filter((d) => d.name?.trim());
    if (!validDeliverables.length) {
      toast.warning('Add at least one named deliverable first.');
      return;
    }
    const nextItems = formData.items.filter((i) => i.itemName?.trim() || Number(i.unitPrice) > 0);
    let added = 0;
    validDeliverables.forEach((del) => {
      if (!nextItems.some((i) => (i.itemName || '').trim().toLowerCase() === del.name.trim().toLowerCase())) {
        nextItems.push({
          itemName: del.name.trim(),
          description: del.description || '',
          quantity: 1,
          unitPrice: 0,
          discount: 0,
        });
        added += 1;
      }
    });
    if (added > 0) {
      setFormData((prev) => ({ ...prev, items: nextItems }));
      toast.success(`Synced ${added} deliverable(s) to cost breakdown.`);
    } else {
      toast.info('All deliverables are already in the cost breakdown.');
    }
  };

  const updateRow = (key, idx, field, value) => {
    setFormData((prev) => {
      const list = [...prev[key]];
      list[idx] = { ...list[idx], [field]: value };
      return { ...prev, [key]: list };
    });
  };

  const addRow = (key, blank) => setFormData((prev) => ({ ...prev, [key]: [...prev[key], blank] }));
  const removeRow = (key, idx) =>
    setFormData((prev) => ({ ...prev, [key]: prev[key].filter((_, i) => i !== idx) }));

  const handleSubmit = async () => {
    setErrorMsg('');
    if (!formData.quotationName.trim()) {
      setErrorMsg('Please enter a quotation title.');
      return;
    }
    if (!isCustomClient && !formData.client) {
      setErrorMsg('Please select an existing client or switch to Custom Client.');
      return;
    }
    if (isCustomClient && !formData.customClientDetails.name.trim()) {
      setErrorMsg('Please enter the custom client name.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...formData,
        deliverables: formData.deliverables.filter((d) => d.name?.trim() || d.description?.trim()),
        extraRequirements: formData.extraRequirements.filter((r) => r.name?.trim() || r.description?.trim()),
        items: formData.items.filter((i) => i.itemName?.trim() || i.description?.trim() || Number(i.unitPrice) > 0),
        customFields: formData.customFields.filter((f) => f.fieldName?.trim()),
        ...calculations,
        total: calculations.grandTotal,
      };
      if (isCustomClient) {
        payload.client = null;
        payload.contact = null;
      } else {
        payload.customClientDetails = null;
      }
      ['client', 'contact', 'deal'].forEach((field) => {
        if (payload[field] === '') payload[field] = null;
      });
      await onSubmit(payload);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || 'Error saving quotation.');
    } finally {
      setLoading(false);
    }
  };

  const selectedClientObj = clients.find((c) => c._id === formData.client);
  const previewClientName = isCustomClient
    ? formData.customClientDetails.name || 'Client Name'
    : selectedClientObj?.name || 'Select a Client';
  const previewClientCompany = isCustomClient
    ? formData.customClientDetails.company
    : selectedClientObj?.company || '';
  const previewClientEmail = isCustomClient
    ? formData.customClientDetails.email
    : selectedClientObj?.email || '';
  const previewClientPhone = isCustomClient
    ? formData.customClientDetails.phone
    : selectedClientObj?.phone || '';

  return (
    <div className="qb-shell">
      {/* Sticky Top Action Bar */}
      <header className="qb-topbar">
        <div className="qb-topbar-left">
          <button type="button" onClick={onCancel} className="btn btn-sm btn-secondary" title="Back">
            <FiX size={16} />
          </button>
          <div>
            <h1 className="qb-topbar-title">{quotation ? 'Edit Quotation' : 'New Quotation'}</h1>
          </div>
          <select
            className="qb-status-select"
            value={formData.status}
            onChange={(e) => handleChange('status', e.target.value)}
            aria-label="Quotation status"
          >
            {['draft', 'sent', 'accepted', 'rejected', 'expired'].map((s) => (
              <option key={s} value={s}>
                {s.toUpperCase()}
              </option>
            ))}
          </select>
        </div>

        <div className="qb-topbar-actions">
          <button
            type="button"
            className="btn btn-outline btn-sm qb-mobile-preview-toggle"
            onClick={() => setMobilePreview((p) => !p)}
          >
            {mobilePreview ? <><FiEdit3 /> Edit Form</> : <><FiEye /> Live Preview</>}
          </button>
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={handleSubmit} disabled={loading}>
            <FiCheck /> {loading ? 'Saving...' : quotation ? 'Save Changes' : 'Create Quotation'}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: '12px',
            marginBottom: '16px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            fontWeight: 600,
            fontSize: '13.5px',
          }}
        >
          {errorMsg}
        </div>
      )}

      <div className="qb-layout">
        {/* LEFT COLUMN: Builder Form */}
        <div className="qb-form-col" style={{ display: mobilePreview ? 'none' : undefined }}>
          {/* Basics & Client */}
          <section className="qb-card">
            <div className="qb-card-head">
              <h2 className="qb-card-title"><FiUser color="#2563eb" /> Client &amp; Quotation Basics</h2>
              <div className="qb-toggle-row">
                <button
                  type="button"
                  className={`qb-toggle-btn ${!isCustomClient ? 'is-active' : ''}`}
                  onClick={() => setIsCustomClient(false)}
                >
                  Existing Client
                </button>
                <button
                  type="button"
                  className={`qb-toggle-btn ${isCustomClient ? 'is-active' : ''}`}
                  onClick={() => setIsCustomClient(true)}
                >
                  New / Custom
                </button>
              </div>
            </div>

            <div className="qb-grid-2">
              <div className="qb-field qb-span-2">
                <label>Quotation Title *</label>
                <input
                  className="qb-input"
                  value={formData.quotationName}
                  onChange={(e) => handleChange('quotationName', e.target.value)}
                  placeholder="e.g. Custom CRM & Website Development Proposal"
                />
              </div>

              <div className="qb-field">
                <label>Link to Deal (Optional)</label>
                <select className="qb-select" value={formData.deal} onChange={(e) => handleDealChange(e.target.value)}>
                  <option value="">— No Deal Linked —</option>
                  {deals.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.title || d.name || 'Untitled Deal'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="qb-field">
                <label>Currency</label>
                <select className="qb-select" value={formData.currency} onChange={(e) => handleChange('currency', e.target.value)}>
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AUD">AUD (A$)</option>
                  <option value="CAD">CAD (C$)</option>
                </select>
              </div>

              {!isCustomClient ? (
                <>
                  <div className="qb-field">
                    <label>Client *</label>
                    <select
                      className="qb-select"
                      value={formData.client}
                      onChange={(e) => setFormData((prev) => ({ ...prev, client: e.target.value, contact: '' }))}
                    >
                      <option value="">— Choose Client —</option>
                      {clients.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.name} {c.company ? `(${c.company})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="qb-field">
                    <label>Contact Person</label>
                    <select
                      className="qb-select"
                      value={formData.contact}
                      onChange={(e) => handleChange('contact', e.target.value)}
                    >
                      <option value="">— Optional —</option>
                      {contacts.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.firstName} {c.lastName}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : (
                <>
                  <div className="qb-field">
                    <label>Client Name *</label>
                    <input
                      className="qb-input"
                      value={formData.customClientDetails.name}
                      onChange={(e) => handleCustomClientChange('name', e.target.value)}
                      placeholder="Full Name"
                    />
                  </div>
                  <div className="qb-field">
                    <label>Company</label>
                    <input
                      className="qb-input"
                      value={formData.customClientDetails.company}
                      onChange={(e) => handleCustomClientChange('company', e.target.value)}
                      placeholder="Business Name"
                    />
                  </div>
                  <div className="qb-field">
                    <label>Email</label>
                    <input
                      type="email"
                      className="qb-input"
                      value={formData.customClientDetails.email}
                      onChange={(e) => handleCustomClientChange('email', e.target.value)}
                      placeholder="client@company.com"
                    />
                  </div>
                  <div className="qb-field">
                    <label>Phone</label>
                    <input
                      type="tel"
                      className="qb-input"
                      value={formData.customClientDetails.phone}
                      onChange={(e) => handleCustomClientChange('phone', e.target.value)}
                      placeholder="+91 98765 43210"
                    />
                  </div>
                  <div className="qb-field qb-span-2">
                    <label>Address</label>
                    <input
                      className="qb-input"
                      value={formData.customClientDetails.address}
                      onChange={(e) => handleCustomClientChange('address', e.target.value)}
                      placeholder="Street, City, State, PIN"
                    />
                  </div>
                </>
              )}

              <div className="qb-field">
                <label>Quotation Date</label>
                <input
                  type="date"
                  className="qb-input"
                  value={formData.quotationDate}
                  onChange={(e) => handleChange('quotationDate', e.target.value)}
                />
              </div>
              <div className="qb-field">
                <label>Valid Until</label>
                <input
                  type="date"
                  className="qb-input"
                  value={formData.priceValidUntil}
                  onChange={(e) => handleChange('priceValidUntil', e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Line Items & Pricing */}
          <section className="qb-card">
            <div className="qb-card-head">
              <h2 className="qb-card-title"><FiDollarSign color="#059669" /> Cost Breakdown / Line Items</h2>
              <button type="button" className="qb-add-btn" onClick={syncDeliverablesToItems}>
                <FiRefreshCw size={12} /> Sync Deliverables
              </button>
            </div>

            <div className="qb-item-list">
              {formData.items.map((item, idx) => {
                const gross = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
                const net = gross - (gross * (parseFloat(item.discount) || 0)) / 100;
                return (
                  <div key={idx} className="qb-row-card">
                    <div className="qb-grid-2">
                      <div className="qb-field">
                        <label>Item / Service Name</label>
                        <input
                          className="qb-input"
                          placeholder="e.g. UI/UX Design & Frontend"
                          value={item.itemName || ''}
                          onChange={(e) => updateRow('items', idx, 'itemName', e.target.value)}
                        />
                      </div>
                      <div className="qb-field">
                        <label>Description</label>
                        <input
                          className="qb-input"
                          placeholder="Short scope detail"
                          value={item.description || ''}
                          onChange={(e) => updateRow('items', idx, 'description', e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="qb-line-grid">
                      <div className="qb-field">
                        <label>Qty</label>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className="qb-input"
                          value={item.quantity}
                          onChange={(e) => updateRow('items', idx, 'quantity', e.target.value)}
                        />
                      </div>
                      <div className="qb-field">
                        <label>Unit Rate ({formData.currency})</label>
                        <input
                          type="number"
                          min="0"
                          className="qb-input"
                          value={item.unitPrice}
                          onChange={(e) => updateRow('items', idx, 'unitPrice', e.target.value)}
                        />
                      </div>
                      <div className="qb-field">
                        <label>Disc %</label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className="qb-input"
                          value={item.discount || 0}
                          onChange={(e) => updateRow('items', idx, 'discount', e.target.value)}
                        />
                      </div>
                      <div className="qb-line-total">{formatCurrency(net, formData.currency)}</div>
                      <button
                        type="button"
                        className="qb-icon-del"
                        onClick={() => removeRow('items', idx)}
                        title="Remove line item"
                      >
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              className="qb-add-btn"
              style={{ marginTop: '12px' }}
              onClick={() => addRow('items', { itemName: '', description: '', quantity: 1, unitPrice: 0, discount: 0 })}
            >
              <FiPlus /> Add Line Item
            </button>

            <div className="qb-grid-3" style={{ marginTop: '18px' }}>
              <div className="qb-field">
                <label>Overall Discount</label>
                <select className="qb-select" value={formData.discountType} onChange={(e) => handleChange('discountType', e.target.value)}>
                  <option value="none">No Discount</option>
                  <option value="percentage">Percentage (%)</option>
                  <option value="fixed">Fixed Amount</option>
                </select>
              </div>
              <div className="qb-field">
                <label>Discount Value</label>
                <input
                  type="number"
                  min="0"
                  disabled={formData.discountType === 'none'}
                  className="qb-input"
                  value={formData.discountValue}
                  onChange={(e) => handleChange('discountValue', e.target.value)}
                />
              </div>
              <div className="qb-field">
                <label>GST / Tax Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  className="qb-input"
                  value={formData.taxRate}
                  onChange={(e) => handleChange('taxRate', e.target.value)}
                />
              </div>
            </div>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formData.taxInclusive}
                onChange={(e) => handleChange('taxInclusive', e.target.checked)}
              />
              <span>Prices are Tax Inclusive</span>
            </label>
          </section>

          {/* Deliverables & Timeline */}
          <section className="qb-card">
            <div className="qb-card-head">
              <h2 className="qb-card-title"><FiLayers color="#6366f1" /> Deliverables &amp; Timeline</h2>
            </div>

            <div className="qb-item-list">
              {formData.deliverables.map((del, idx) => (
                <div key={idx} className="qb-row-card">
                  <div className="qb-grid-3">
                    <div className="qb-field">
                      <label>Deliverable</label>
                      <input
                        className="qb-input"
                        placeholder="e.g. Mobile App Screens"
                        value={del.name || ''}
                        onChange={(e) => updateRow('deliverables', idx, 'name', e.target.value)}
                      />
                    </div>
                    <div className="qb-field">
                      <label>Description</label>
                      <input
                        className="qb-input"
                        placeholder="Scope detail"
                        value={del.description || ''}
                        onChange={(e) => updateRow('deliverables', idx, 'description', e.target.value)}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                      <div className="qb-field" style={{ flex: 1 }}>
                        <label>Timeline</label>
                        <input
                          className="qb-input"
                          placeholder="e.g. 2 Weeks"
                          value={del.customTimelineText || ''}
                          onChange={(e) => updateRow('deliverables', idx, 'customTimelineText', e.target.value)}
                        />
                      </div>
                      <button type="button" className="qb-icon-del" onClick={() => removeRow('deliverables', idx)}>
                        <FiTrash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="qb-add-btn"
              style={{ marginTop: '12px' }}
              onClick={() => addRow('deliverables', { name: '', description: '', customTimelineText: '' })}
            >
              <FiPlus /> Add Deliverable
            </button>

            <div className="qb-grid-2" style={{ marginTop: '16px' }}>
              <div className="qb-field qb-span-2">
                <label>Overall Delivery Timeline</label>
                <input
                  className="qb-input"
                  placeholder="e.g. 4–6 Weeks from kick-off"
                  value={formData.deliveryTimeline}
                  onChange={(e) => handleChange('deliveryTimeline', e.target.value)}
                />
              </div>
              <div className="qb-field qb-span-2">
                <label>Payment Terms</label>
                <textarea
                  rows={2}
                  className="qb-textarea"
                  value={formData.paymentTerms}
                  onChange={(e) => handleChange('paymentTerms', e.target.value)}
                />
              </div>
              <div className="qb-field qb-span-2">
                <label>Client Notes / Exclusions</label>
                <textarea
                  rows={2}
                  className="qb-textarea"
                  placeholder="Domain, hosting, third-party API fees..."
                  value={formData.notes}
                  onChange={(e) => handleChange('notes', e.target.value)}
                />
              </div>
            </div>
          </section>

          {/* Extra Requirements & Custom Fields */}
          <section className="qb-card">
            <div className="qb-card-head">
              <h2 className="qb-card-title"><FiFileText color="#d97706" /> Extra Requirements &amp; Custom Fields</h2>
            </div>

            <div className="qb-item-list">
              {formData.extraRequirements.map((req, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr auto', gap: '8px', alignItems: 'center' }}>
                  <input className="qb-input" placeholder="Requirement" value={req.name || ''} onChange={(e) => updateRow('extraRequirements', idx, 'name', e.target.value)} />
                  <input className="qb-input" placeholder="Details" value={req.description || ''} onChange={(e) => updateRow('extraRequirements', idx, 'description', e.target.value)} />
                  <button type="button" className="qb-icon-del" onClick={() => removeRow('extraRequirements', idx)}><FiTrash2 size={14} /></button>
                </div>
              ))}
            </div>
            <button type="button" className="qb-add-btn" style={{ marginTop: '10px', marginBottom: '16px' }} onClick={() => addRow('extraRequirements', { name: '', description: '' })}>
              <FiPlus /> Add Requirement
            </button>

            <div className="qb-item-list">
              {formData.customFields.map((cf, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr auto', gap: '8px', alignItems: 'center' }}>
                  <input className="qb-input" placeholder="Label (e.g. Warranty)" value={cf.fieldName || ''} onChange={(e) => updateRow('customFields', idx, 'fieldName', e.target.value)} />
                  <input className="qb-input" placeholder="Value" value={cf.fieldValue || ''} onChange={(e) => updateRow('customFields', idx, 'fieldValue', e.target.value)} />
                  <button type="button" className="qb-icon-del" onClick={() => removeRow('customFields', idx)}><FiTrash2 size={14} /></button>
                </div>
              ))}
            </div>
            <button type="button" className="qb-add-btn" style={{ marginTop: '10px' }} onClick={() => addRow('customFields', { fieldName: '', fieldValue: '' })}>
              <FiPlus /> Add Custom Field
            </button>
          </section>
        </div>

        {/* RIGHT COLUMN: Live Branded Preview Sheet */}
        <aside className="qb-preview-col" aria-label="Live quotation preview">
          <div className="qb-sheet">
            <div className="qb-sheet-banner">
              <div>
                <div style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: '#93c5fd' }}>
                  Live Quotation Preview
                </div>
                <h2 style={{ margin: '5px 0 4px', fontSize: '18px', fontWeight: 800 }}>
                  {formData.quotationName || 'Untitled Quotation'}
                </h2>
                <div style={{ fontSize: '12px', color: '#cbd5e1' }}>
                  {quotation?.quotationNumber ? `#${quotation.quotationNumber} • ` : ''}
                  {formData.quotationDate ? formatDate(formData.quotationDate) : 'Today'}
                  {formData.priceValidUntil ? ` → Valid till ${formatDate(formData.priceValidUntil)}` : ''}
                </div>
              </div>
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  background: 'rgba(255,255,255,0.18)',
                  color: '#ffffff',
                  textTransform: 'uppercase',
                  flexShrink: 0,
                }}
              >
                {formData.status}
              </span>
            </div>

            <div className="qb-sheet-body">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', fontSize: '12.5px' }}>
                <div>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Prepared For</div>
                  <strong style={{ display: 'block', fontSize: '14.5px', marginTop: '2px' }}>{previewClientName}</strong>
                  {previewClientCompany && <div style={{ color: '#475569' }}>{previewClientCompany}</div>}
                  {previewClientEmail && <div style={{ color: '#64748b' }}>{previewClientEmail}</div>}
                  {previewClientPhone && <div style={{ color: '#64748b' }}>{previewClientPhone}</div>}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Amount Payable</div>
                  <div style={{ fontSize: '20px', fontWeight: 800, color: '#059669' }}>
                    {formatCurrency(calculations.grandTotal, formData.currency)}
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    {formData.taxInclusive ? 'Tax Inclusive' : `+ ${formData.taxRate || 0}% Tax`}
                  </div>
                </div>
              </div>

              <table className="qb-sheet-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th style={{ textAlign: 'center' }}>Qty</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {formData.items.filter((i) => i.itemName || i.description || Number(i.unitPrice) > 0).length > 0 ? (
                    formData.items
                      .filter((i) => i.itemName || i.description || Number(i.unitPrice) > 0)
                      .map((item, idx) => {
                        const gross = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
                        const net = gross - (gross * (parseFloat(item.discount) || 0)) / 100;
                        return (
                          <tr key={idx}>
                            <td>
                              <strong>{item.itemName || item.description}</strong>
                              {item.description && item.itemName && (
                                <div style={{ fontSize: '11px', color: '#64748b' }}>{item.description}</div>
                              )}
                            </td>
                            <td style={{ textAlign: 'center' }}>{item.quantity || 1}</td>
                            <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(net, formData.currency)}</td>
                          </tr>
                        );
                      })
                  ) : (
                    <tr>
                      <td colSpan="3" style={{ textAlign: 'center', color: '#94a3b8', padding: '18px' }}>
                        Add line items to preview pricing...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              <div className="qb-sheet-totals">
                <div className="qb-sheet-total-row">
                  <span>Subtotal</span>
                  <strong>{formatCurrency(calculations.subtotal, formData.currency)}</strong>
                </div>
                {calculations.totalDiscount > 0 && (
                  <div className="qb-sheet-total-row" style={{ color: '#dc2626' }}>
                    <span>Discount</span>
                    <span>- {formatCurrency(calculations.totalDiscount, formData.currency)}</span>
                  </div>
                )}
                <div className="qb-sheet-total-row">
                  <span>Tax ({formData.taxRate || 0}%)</span>
                  <span>{formatCurrency(calculations.taxAmount, formData.currency)}</span>
                </div>
                <div className="qb-sheet-total-row grand">
                  <span>Grand Total</span>
                  <span>{formatCurrency(calculations.grandTotal, formData.currency)}</span>
                </div>
              </div>

              {(formData.deliveryTimeline || formData.paymentTerms || formData.notes) && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '12px', fontSize: '12px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {formData.deliveryTimeline && (
                    <div><strong>Timeline:</strong> {formData.deliveryTimeline}</div>
                  )}
                  {formData.paymentTerms && (
                    <div><strong>Payment Terms:</strong> {formData.paymentTerms}</div>
                  )}
                  {formData.notes && (
                    <div><strong>Notes:</strong> {formData.notes}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default QuotationForm;
