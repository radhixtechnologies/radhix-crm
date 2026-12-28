const crypto = require('crypto');
const mongoose = require('mongoose');
const OutboundWebhook = require('../models/OutboundWebhook');
const LoyaltyAccount = require('../models/LoyaltyAccount');
const DndContact = require('../models/DndContact');
const { applyTenantScope, getTenantCompanyId } = require('../utils/tenantHelper');
const { encryptSecret, decryptSecret } = require('../utils/secretCipher');

const computeLoyaltyTier = (lifetimeEarned = 0) => {
  const pts = Number(lifetimeEarned) || 0;
  if (pts >= 10000) return 'platinum';
  if (pts >= 3000) return 'gold';
  if (pts >= 1000) return 'silver';
  return 'bronze';
};

const isSafeWebhookUrl = (rawUrl) => {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === 'localhost' || host.endsWith('.local')) return false;
    if (/^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host)) return false;
    if (host.includes(':') || host === '::1') return false;
    return true;
  } catch {
    return false;
  }
};

const signWebhookPayload = (payloadString, secret) =>
  crypto.createHmac('sha256', String(secret || '')).update(String(payloadString || '')).digest('hex');

exports.computeLoyaltyTier = computeLoyaltyTier;
exports.isSafeWebhookUrl = isSafeWebhookUrl;
exports.signWebhookPayload = signWebhookPayload;

exports.getOverview = async (req, res) => {
  try {
    const scope = await applyTenantScope({}, req.user, 'default');
    const [webhooks, loyalty, dnd] = await Promise.all([
      OutboundWebhook.find(scope).sort({ createdAt: -1 }).limit(50).lean(),
      LoyaltyAccount.find(scope).sort({ pointsBalance: -1 }).limit(150).lean(),
      DndContact.find(scope).sort({ createdAt: -1 }).limit(200).lean(),
    ]);
    res.json({ success: true, data: { webhooks, loyalty, dnd } });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Outbound Webhooks
exports.createWebhook = async (req, res) => {
  try {
    const { name, url, events = ['lead.created', 'deal.won', 'invoice.paid'] } = req.body || {};
    if (!name || !isSafeWebhookUrl(url)) {
      return res.status(400).json({ success: false, message: 'Provide a name and a public HTTPS webhook URL.' });
    }
    const companyId = await getTenantCompanyId(req.user);
    if (!companyId) return res.status(400).json({ success: false, message: 'Attach a workspace company first.' });
    const secret = `whsec_${crypto.randomBytes(16).toString('hex')}`;
    const doc = await OutboundWebhook.create({
      company: companyId,
      name: String(name).trim(),
      url: String(url).trim(),
      signingSecretEncrypted: encryptSecret(secret),
      secretPrefix: secret.slice(0, 12),
      enabled: true,
      events: Array.isArray(events) && events.length ? events.map(String) : ['lead.created'],
      createdBy: req.user._id,
    });
    res.status(201).json({
      success: true,
      message: 'Webhook endpoint created! Copy your signing secret now.',
      data: { ...doc.toObject(), signingSecretOnce: secret },
    });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.toggleWebhook = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await OutboundWebhook.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Webhook not found.' });
    doc.enabled = !doc.enabled;
    await doc.save();
    res.json({ success: true, message: doc.enabled ? 'Webhook enabled.' : 'Webhook paused.', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.testWebhook = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await OutboundWebhook.findOne(scoped).select('+signingSecretEncrypted');
    if (!doc) return res.status(404).json({ success: false, message: 'Webhook not found.' });
    if (!isSafeWebhookUrl(doc.url)) return res.status(400).json({ success: false, message: 'Blocked unsafe destination URL.' });

    const payload = JSON.stringify({ event: 'webhook.test', timestamp: new Date().toISOString(), source: 'Radhix CRM' });
    const rawSecret = decryptSecret(doc.signingSecretEncrypted);
    const signature = signWebhookPayload(payload, rawSecret);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    let statusCode = 0;
    try {
      const response = await fetch(doc.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Radhix-Signature': signature },
        body: payload,
        signal: controller.signal,
      });
      statusCode = response.status;
    } finally {
      clearTimeout(timer);
    }
    doc.lastTriggeredAt = new Date();
    doc.lastStatusCode = statusCode;
    if (statusCode >= 200 && statusCode < 300) {
      doc.successCount = (doc.successCount || 0) + 1;
      doc.lastError = '';
    } else {
      doc.failureCount = (doc.failureCount || 0) + 1;
      doc.lastError = `HTTP ${statusCode}`;
    }
    await doc.save();

    res.json({ success: statusCode >= 200 && statusCode < 300, statusCode, message: `Destination responded HTTP ${statusCode}.` });
  } catch (error) {
    res.status(502).json({ success: false, message: `Test delivery failed: ${error.message}` });
  }
};

exports.deleteWebhook = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await OutboundWebhook.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'Webhook not found.' });
    res.json({ success: true, message: 'Webhook deleted.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Loyalty Wallet & Points
exports.createLoyaltyAccount = async (req, res) => {
  try {
    const { customerName, phone = '', initialPoints = 0 } = req.body || {};
    if (!customerName || !String(customerName).trim()) return res.status(400).json({ success: false, message: 'Customer name is required.' });
    const companyId = await getTenantCompanyId(req.user);
    const pts = Math.max(0, Math.round(Number(initialPoints) || 0));
    const doc = await LoyaltyAccount.create({
      company: companyId || null,
      customerName: String(customerName).trim(),
      phone: String(phone || '').trim(),
      pointsBalance: pts,
      lifetimeEarned: pts,
      tier: computeLoyaltyTier(pts),
      history: pts > 0 ? [{ type: 'earn', points: pts, note: 'Welcome bonus' }] : [],
      createdBy: req.user._id,
    });
    res.status(201).json({ success: true, message: 'Loyalty wallet created!', data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.adjustLoyaltyPoints = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const { type = 'earn', points, note = '' } = req.body || {};
    const qty = Math.max(1, Math.round(Number(points) || 0));
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const doc = await LoyaltyAccount.findOne(scoped);
    if (!doc) return res.status(404).json({ success: false, message: 'Wallet not found.' });

    if (type === 'redeem') {
      if (qty > doc.pointsBalance) return res.status(400).json({ success: false, message: 'Insufficient points balance.' });
      doc.pointsBalance -= qty;
      doc.lifetimeRedeemed += qty;
    } else {
      doc.pointsBalance += qty;
      doc.lifetimeEarned += qty;
      doc.tier = computeLoyaltyTier(doc.lifetimeEarned);
    }
    doc.history.push({ type: type === 'redeem' ? 'redeem' : 'earn', points: qty, note: String(note || '').trim() });
    await doc.save();

    res.json({ success: true, message: `Loyalty wallet updated (${doc.pointsBalance} pts, ${doc.tier.toUpperCase()}).`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// DND / Opt-Out Compliance Registry
exports.addDnd = async (req, res) => {
  try {
    const cleanPhone = String(req.body?.phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) return res.status(400).json({ success: false, message: 'Valid 10+ digit phone number required.' });
    const companyId = await getTenantCompanyId(req.user);
    const doc = await DndContact.create({
      company: companyId || null,
      phone: cleanPhone.slice(-10),
      channel: ['all', 'call', 'whatsapp', 'sms'].includes(req.body?.channel) ? req.body.channel : 'all',
      reason: String(req.body?.reason || 'Customer requested opt-out').trim(),
      addedBy: req.user._id,
    });
    res.status(201).json({ success: true, message: `${doc.phone} added to DND registry.`, data: doc });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteDnd = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const scoped = await applyTenantScope({ _id: req.params.id }, req.user, 'default');
    const deleted = await DndContact.findOneAndDelete(scoped);
    if (!deleted) return res.status(404).json({ success: false, message: 'DND entry not found.' });
    res.json({ success: true, message: 'Removed from DND registry.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
