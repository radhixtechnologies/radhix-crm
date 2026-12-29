const Quotation = require('../models/Quotation');
const Invoice = require('../models/Invoice');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { validateQuotationPayload, nextAtomicPrefixedNumber, friendlyDbError } = require('../utils/validators');
const fail = (res, e, fallback = 'Failed to process quotation request.') => {
  const f = friendlyDbError(e, fallback);
  return res.status(f.statusCode).json({ success: false, message: f.message });
};
const calculate = (data) => {
  const items = Array.isArray(data.items) ? data.items : [];
  const subtotal = items.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.rate ?? item.unitPrice) || 0), 0);
  const lineDiscount = items.reduce((sum, item) => {
    const amt = (Number(item.quantity) || 0) * (Number(item.rate ?? item.unitPrice) || 0);
    return sum + (amt * (Number(item.discount) || 0)) / 100;
  }, 0);
  const discount = lineDiscount + (data.discountType === 'percentage' ? Math.max(0, subtotal - lineDiscount) * (Number(data.discountValue) || 0) / 100 : data.discountType === 'fixed' ? (Number(data.discountValue) || 0) : 0);
  const taxable = Math.max(0, subtotal - discount);
  const taxRate = Number(data.taxRate) || 0;
  const taxAmount = data.taxInclusive ? taxable - taxable / (1 + taxRate / 100) : taxable * taxRate / 100;
  const grandTotal = data.taxInclusive ? taxable : taxable + taxAmount;
  return { subtotal, totalDiscount: discount, taxAmount, grandTotal, total: grandTotal };
};
exports.getAllQuotes = async (req, res) => { try { res.json({ success: true, data: await Quotation.find({ isDeleted: false }).populate('client contact').sort({ createdAt: -1 }) }); } catch (e) { fail(res, e); } };
exports.getQuoteById = async (req, res) => { try { const data = await Quotation.findOne({ _id: req.params.id, isDeleted: false }).populate('client contact'); if (!data) return res.status(404).json({ success: false, message: 'Quote not found' }); res.json({ success: true, data }); } catch (e) { fail(res, e); } };
exports.createQuote = async (req, res) => {
  try {
    const validationError = validateQuotationPayload(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    const companyId = await getTenantCompanyId(req.user);
    const scopeFilter = companyId ? { tenantCompany: companyId } : { tenantCompany: null };
    const scopeKey = companyId ? String(companyId) : 'global';
    const totals = calculate(req.body);
    const body = { ...req.body };
    delete body.quotationNumber;
    delete body.tenantCompany;
    const quotationNumber = await nextAtomicPrefixedNumber(Quotation, 'quotationNumber', 'QUO', scopeFilter, scopeKey);
    res.status(201).json({ success: true, data: await Quotation.create({ ...body, quotationNumber, tenantCompany: companyId || null, createdBy: req.user?._id, ...totals }) });
  } catch (e) { fail(res, e, 'Could not create quotation.'); }
};
exports.updateQuote = async (req, res) => {
  try {
    const validationError = validateQuotationPayload(req.body);
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    const body = { ...req.body };
    delete body.quotationNumber;
    delete body.tenantCompany;
    res.json({ success: true, data: await Quotation.findByIdAndUpdate(req.params.id, { ...body, ...calculate(body) }, { new: true, runValidators: true }) });
  } catch (e) { fail(res, e, 'Could not update quotation.'); }
};
exports.deleteQuote = async (req, res) => { try { res.json({ success: true, data: await Quotation.findByIdAndUpdate(req.params.id, { isDeleted: true }, { new: true }) }); } catch (e) { fail(res, e); } };
exports.sendQuote = async (req, res) => { try { res.json({ success: true, data: await Quotation.findByIdAndUpdate(req.params.id, { status: 'sent', emailSent: true, emailSentAt: new Date() }, { new: true }) }); } catch (e) { fail(res, e); } };
exports.acceptQuote = async (req, res) => { try { res.json({ success: true, data: await Quotation.findByIdAndUpdate(req.params.id, { status: 'accepted' }, { new: true }) }); } catch (e) { fail(res, e); } };
exports.convertToInvoice = async (req, res) => { try { const quote = await Quotation.findById(req.params.id); if (!quote) return res.status(404).json({ success: false, message: 'Quote not found' }); const count = await Invoice.countDocuments(); const invoice = await Invoice.create({ invoiceNumber: `INV-${String(count + 1).padStart(6, '0')}`, client: quote.client, issueDate: new Date(), dueDate: new Date(Date.now() + 30 * 86400000), items: quote.items, subtotal: quote.subtotal, tax: quote.taxAmount, discount: quote.totalDiscount, total: quote.grandTotal, balanceDue: quote.grandTotal, createdBy: req.user._id }); res.status(201).json({ success: true, data: invoice }); } catch (e) { res.status(400).json({ success: false, message: e.message }); } };