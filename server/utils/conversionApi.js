const crypto = require('crypto');

function sha256Normalized(value = '') {
  const clean = String(value || '').trim().toLowerCase();
  if (!clean) return null;
  return crypto.createHash('sha256').update(clean).digest('hex');
}

function normalizePhoneE164Digits(raw = '') {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

/**
 * Pure Meta Conversions API (CAPI) payload builder with SHA-256 PII hashing.
 */
function buildMetaCapiPayload({
  eventName = 'Purchase',
  eventId,
  eventTime = Math.floor(Date.now() / 1000),
  email = '',
  phone = '',
  value = 0,
  currency = 'INR',
  sourceUrl = '',
} = {}) {
  const userData = {};
  const emailHash = sha256Normalized(email);
  const phoneDigits = normalizePhoneE164Digits(phone);
  const phoneHash = phoneDigits ? sha256Normalized(phoneDigits) : null;
  if (emailHash) userData.em = [emailHash];
  if (phoneHash) userData.ph = [phoneHash];

  return {
    data: [
      {
        event_name: eventName,
        event_time: eventTime,
        event_id: eventId || `evt_${eventTime}_${Math.random().toString(36).slice(2, 8)}`,
        action_source: 'system_generated',
        ...(sourceUrl ? { event_source_url: sourceUrl } : {}),
        user_data: userData,
        custom_data: {
          currency,
          value: Math.round((Number(value) || 0) * 100) / 100,
        },
      },
    ],
  };
}

/**
 * Pure Google Ads Offline Conversion payload builder (SHA-256 enhanced conversions).
 */
function buildGoogleAdsPayload({
  conversionAction = 'deal_won',
  email = '',
  phone = '',
  gclid = '',
  value = 0,
  currency = 'INR',
  occurredAt = new Date().toISOString(),
} = {}) {
  return {
    conversionAction,
    ...(gclid ? { gclid } : {}),
    conversionDateTime: occurredAt,
    conversionValue: Math.round((Number(value) || 0) * 100) / 100,
    currencyCode: currency,
    userIdentifiers: [
      ...(email ? [{ hashedEmail: sha256Normalized(email) }] : []),
      ...(phone ? [{ hashedPhoneNumber: sha256Normalized(`+${normalizePhoneE164Digits(phone)}`) }] : []),
    ],
  };
}

/**
 * Optional non-blocking dispatcher. Fires ONLY when tenant/env keys are configured.
 */
async function dispatchConversionEvent({
  eventName = 'Purchase',
  eventId,
  email,
  phone,
  value,
  gclid,
  sourceUrl,
  metaPixelId = process.env.META_PIXEL_ID,
  metaAccessToken = process.env.META_CAPI_ACCESS_TOKEN,
  googleWebhookUrl = process.env.GOOGLE_ADS_CONVERSION_WEBHOOK,
} = {}) {
  const results = { meta: 'skipped', google: 'skipped' };
  const metaPayload = buildMetaCapiPayload({ eventName, eventId, email, phone, value, sourceUrl });
  const googlePayload = buildGoogleAdsPayload({ conversionAction: eventName, email, phone, gclid, value });

  if (metaPixelId && metaAccessToken && typeof fetch === 'function') {
    try {
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(metaPixelId)}/events?access_token=${encodeURIComponent(metaAccessToken)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(metaPayload),
      });
      results.meta = resp.ok ? 'sent' : `http_${resp.status}`;
    } catch {
      results.meta = 'error';
    }
  }

  if (googleWebhookUrl && typeof fetch === 'function') {
    try {
      const resp = await fetch(googleWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(googlePayload),
      });
      results.google = resp.ok ? 'sent' : `http_${resp.status}`;
    } catch {
      results.google = 'error';
    }
  }

  return results;
}

module.exports = {
  sha256Normalized,
  normalizePhoneE164Digits,
  buildMetaCapiPayload,
  buildGoogleAdsPayload,
  dispatchConversionEvent,
};
