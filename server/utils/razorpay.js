const crypto = require('node:crypto');

const getRazorpayCredentials = () => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    const error = new Error('Razorpay is not configured on the server');
    error.statusCode = 503;
    throw error;
  }
  return { keyId, keySecret };
};

const verifyHmacSignature = (payload, signature, secret) => {
  if (!Buffer.isBuffer(payload) && typeof payload !== 'string') return false;
  if (typeof signature !== 'string' || !signature || typeof secret !== 'string' || !secret) return false;

  const expected = crypto.createHmac('sha256', secret).update(payload).digest();
  let received;
  try {
    received = Buffer.from(signature, 'hex');
  } catch {
    return false;
  }
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
};

const requestRazorpay = async (path, { method = 'GET', body } = {}) => {
  const { keyId, keySecret } = getRazorpayCredentials();
  const response = await fetch(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json();

  if (!response.ok) {
    const error = new Error(data?.error?.description || 'Razorpay request failed');
    error.statusCode = response.status >= 400 && response.status < 500 ? 400 : 502;
    throw error;
  }

  return data;
};

module.exports = {
  getRazorpayCredentials,
  verifyHmacSignature,
  requestRazorpay,
};
