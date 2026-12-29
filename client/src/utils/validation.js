const PHONE_ALLOWED_CHARS = /^[+]?[\d\s().-]+$/;

export function getPhoneError(raw = '', { required = false, label = 'Phone number' } = {}) {
  const str = String(raw ?? '').trim();
  if (!str) return required ? `${label} is required.` : '';
  if (!PHONE_ALLOWED_CHARS.test(str)) {
    return `${label} can only contain digits, spaces, +, -, and parentheses.`;
  }
  const digits = str.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return `${label} must be a valid 10-digit number (country code allowed).`;
  }
  return '';
}

export function isValidPhone(raw = '', opts = {}) {
  return !getPhoneError(raw, opts);
}

export function getAmountError(raw, label = 'Amount', { allowZero = true, max = null } = {}) {
  if (raw === '' || raw === null || raw === undefined) return '';
  const n = Number(raw);
  if (!Number.isFinite(n)) return `${label} must be a valid number.`;
  if (allowZero ? n < 0 : n <= 0) {
    return allowZero ? `${label} cannot be negative.` : `${label} must be greater than 0.`;
  }
  if (max !== null && n > max) return `${label} cannot exceed ${max}.`;
  return '';
}

export function validateQuotationForm(formData, { isCustomClient = false } = {}) {
  if (!formData?.quotationName?.trim()) return 'Please enter a quotation title.';
  if (!isCustomClient && !formData.client) {
    return 'Please select an existing client or switch to Custom Client.';
  }
  if (isCustomClient && !formData.customClientDetails?.name?.trim()) {
    return 'Please enter the custom client name.';
  }
  if (isCustomClient && formData.customClientDetails?.phone) {
    const phoneErr = getPhoneError(formData.customClientDetails.phone, { label: 'Client phone' });
    if (phoneErr) return phoneErr;
  }

  const items = Array.isArray(formData.items) ? formData.items : [];
  let subtotal = 0;
  let lineDiscounts = 0;
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] || {};
    const qtyErr = getAmountError(item.quantity, `Item ${i + 1} quantity`, { allowZero: false });
    if (qtyErr) return qtyErr;
    const rateErr = getAmountError(item.unitPrice, `Item ${i + 1} rate`, { allowZero: true });
    if (rateErr) return rateErr;
    const discErr = getAmountError(item.discount, `Item ${i + 1} discount (%)`, { allowZero: true, max: 100 });
    if (discErr) return discErr;
    const amt = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    subtotal += amt;
    lineDiscounts += (amt * (Number(item.discount) || 0)) / 100;
  }

  if (formData.discountType === 'percentage') {
    const err = getAmountError(formData.discountValue, 'Overall discount (%)', { allowZero: true, max: 100 });
    if (err) return err;
  } else if (formData.discountType === 'fixed') {
    const err = getAmountError(formData.discountValue, 'Overall discount', { allowZero: true });
    if (err) return err;
    const afterLine = Math.max(0, subtotal - lineDiscounts);
    if ((Number(formData.discountValue) || 0) > afterLine && subtotal > 0) {
      return 'Overall fixed discount cannot exceed the subtotal.';
    }
  } else if (Number(formData.discountValue) < 0) {
    return 'Discount cannot be negative.';
  }

  const taxErr = getAmountError(formData.taxRate, 'Tax rate (%)', { allowZero: true, max: 100 });
  if (taxErr) return taxErr;

  return '';
}
