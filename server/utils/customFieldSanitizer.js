const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const sanitizeCustomFields = (raw) => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = String(k || '').trim().toLowerCase();
    if (!key || key.length > 64 || UNSAFE_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
      continue;
    }
    if (v === undefined) continue;
    if (v === null || typeof v === 'boolean' || typeof v === 'number') {
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      clean[key] = v;
    } else if (typeof v === 'string') {
      clean[key] = v.trim().slice(0, 1000);
    } else if (Array.isArray(v)) {
      clean[key] = v.slice(0, 20).map((item) => String(item ?? '').trim().slice(0, 120)).filter(Boolean);
    }
  }
  return clean;
};

module.exports = { sanitizeCustomFields };
