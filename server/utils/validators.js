const Counter = require('../models/Counter');

const PHONE_ALLOWED_CHARS = /^[+]?[\d\s().-]+$/;

/**
 * Validates Indian / international phone numbers (10-15 digits total; rejects letters like "abc").
 */
function normalizePhoneDigits(raw = '') {
  return String(raw ?? '').replace(/\D/g, '');
}

function isValidPhone(raw = '', { required = false } = {}) {
  const str = String(raw ?? '').trim();
  if (!str) return !required;
  if (!PHONE_ALLOWED_CHARS.test(str)) return false;
  const digits = normalizePhoneDigits(str);
  return digits.length >= 10 && digits.length <= 15;
}

function getPhoneValidationError(raw = '', { required = false, label = 'Phone number' } = {}) {
  const str = String(raw ?? '').trim();
  if (!str) return required ? `${label} is required.` : null;
  if (!PHONE_ALLOWED_CHARS.test(str)) {
    return `${label} can only contain digits, spaces, +, -, and parentheses.`;
  }
  const digits = normalizePhoneDigits(str);
  if (digits.length < 10 || digits.length > 15) {
    return `${label} must be a valid 10-digit number (country code allowed).`;
  }
  return null;
}

/**
 * Validates numeric monetary/quantity fields cleanly.
 */
function validateNonNegativeNumber(raw, label, { allowZero = true, max = null } = {}) {
  if (raw === undefined || raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return `${label} must be a valid number.`;
  if (allowZero ? n < 0 : n <= 0) {
    return allowZero ? `${label} cannot be negative.` : `${label} must be greater than 0.`;
  }
  if (max !== null && n > max) return `${label} cannot exceed ${max}.`;
  return null;
}

/**
 * Validates quotation line items, discount, and tax rules.
 */
function validateQuotationPayload(body = {}) {
  const items = Array.isArray(body.items) ? body.items : [];
  let subtotal = 0;
  let lineDiscounts = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i] || {};
    const qtyErr = validateNonNegativeNumber(item.quantity, `Item ${i + 1} quantity`, { allowZero: false });
    if (qtyErr && item.quantity !== undefined && item.quantity !== '') return qtyErr;
    const priceErr = validateNonNegativeNumber(item.unitPrice ?? item.rate, `Item ${i + 1} rate`, { allowZero: true });
    if (priceErr) return priceErr;
    const discErr = validateNonNegativeNumber(item.discount, `Item ${i + 1} discount (%)`, { allowZero: true, max: 100 });
    if (discErr) return discErr;

    const q = Number(item.quantity) || 0;
    const p = Number(item.unitPrice ?? item.rate) || 0;
    const d = Number(item.discount) || 0;
    const amt = q * p;
    subtotal += amt;
    lineDiscounts += (amt * d) / 100;
  }

  const discountType = body.discountType || 'none';
  if (discountType === 'percentage') {
    const err = validateNonNegativeNumber(body.discountValue, 'Overall discount (%)', { allowZero: true, max: 100 });
    if (err) return err;
  } else if (discountType === 'fixed') {
    const err = validateNonNegativeNumber(body.discountValue, 'Overall discount', { allowZero: true });
    if (err) return err;
    const afterLine = Math.max(0, subtotal - lineDiscounts);
    if ((Number(body.discountValue) || 0) > afterLine && subtotal > 0) {
      return 'Overall fixed discount cannot exceed the subtotal.';
    }
  } else if (body.discountValue !== undefined && Number(body.discountValue) < 0) {
    return 'Discount cannot be negative.';
  }

  const taxErr = validateNonNegativeNumber(body.taxRate, 'Tax rate (%)', { allowZero: true, max: 100 });
  if (taxErr) return taxErr;

  if (body.customClientDetails?.phone) {
    const phoneErr = getPhoneValidationError(body.customClientDetails.phone, { label: 'Client phone' });
    if (phoneErr) return phoneErr;
  }

  return null;
}

/**
 * Generates an atomic, collision-free sequence number backed by Mongo Counter.
 * Automatically seeds above the current highest numeric suffix in the collection
 * so pre-existing records or deletions can never cause duplicate QUO-000001 errors.
 */
async function nextAtomicPrefixedNumber(Model, field, prefix, scopeFilter = {}, scopeKey = 'global') {
  const counterId = `${prefix}:${scopeKey}`;
  const existing = await Model.find(scopeFilter).select(field).lean();
  let maxExisting = 0;
  for (const doc of existing) {
    const m = String(doc?.[field] || '').match(/(\d+)$/);
    if (m) {
      const val = parseInt(m[1], 10);
      if (Number.isFinite(val) && val > maxExisting) maxExisting = val;
    }
  }

  // Also guard against legacy global unique indexes by checking global max for Quotation
  if (prefix === 'QUO' && Object.keys(scopeFilter).length > 0) {
    const globalDocs = await Model.find({}).select(field).lean();
    for (const doc of globalDocs) {
      const m = String(doc?.[field] || '').match(/(\d+)$/);
      if (m) {
        const val = parseInt(m[1], 10);
        if (Number.isFinite(val) && val > maxExisting) maxExisting = val;
      }
    }
  }

  // Atomically advance counter above maxExisting if needed
  await Counter.updateOne(
    { _id: counterId },
    { $max: { seq: maxExisting } },
    { upsert: true }
  );

  const updated = await Counter.findByIdAndUpdate(
    counterId,
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  ).lean();

  return `${prefix}-${String(updated.seq).padStart(6, '0')}`;
}

/**
 * Maps raw database / Mongoose errors to friendly user-facing messages.
 * Never leaks raw Mongo E11000 / index names / stack details.
 */
function friendlyDbError(error, fallback = 'Something went wrong. Please try again.') {
  if (!error) return { statusCode: 500, message: fallback };
  if (error.statusCode && error.statusCode < 500) {
    return { statusCode: error.statusCode, message: error.message || fallback };
  }
  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern || error.keyValue || {})[0] || '';
    if (field.toLowerCase().includes('quotation')) {
      return { statusCode: 409, message: 'A quotation with that number already exists. Please try saving again.' };
    }
    if (field.toLowerCase().includes('email')) {
      return { statusCode: 409, message: 'An account or record with this email already exists.' };
    }
    if (field.toLowerCase().includes('phone')) {
      return { statusCode: 409, message: 'A record with this phone number already exists.' };
    }
    return { statusCode: 409, message: 'This record already exists. Please check for duplicates and try again.' };
  }
  if (error.name === 'ValidationError') {
    const first = Object.values(error.errors || {})[0];
    return { statusCode: 400, message: first?.message || 'Please check the entered values and try again.' };
  }
  if (error.name === 'CastError') {
    return { statusCode: 400, message: 'Invalid record reference provided.' };
  }
  return { statusCode: error.statusCode || 500, message: fallback };
}

module.exports = {
  normalizePhoneDigits,
  isValidPhone,
  getPhoneValidationError,
  validateNonNegativeNumber,
  validateQuotationPayload,
  nextAtomicPrefixedNumber,
  friendlyDbError,
};
