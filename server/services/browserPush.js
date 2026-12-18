const mongoose = require('mongoose');
const push = require('web-push');
const Session = require('../models/Session');
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  session: { type: mongoose.Schema.Types.ObjectId, required: true, unique: true },
  endpoint: { type: String, required: true, unique: true },
  keys: { auth: String, p256dh: String },
  expiresAt: { type: Date, required: true, expires: 0 },
});
const Device = mongoose.model('BrowserPushDevice', schema);

function configuration(env = process.env) {
  const { PUSH_PUBLIC_KEY: publicKey, PUSH_PRIVATE_KEY: privateKey, PUSH_SUBJECT: subject } = env;
  if (!/^mailto:[^\s@]+@[^\s@]+$/.test(subject || '')) return null;
  try {
    const key = require('node:crypto').createECDH('prime256v1');
    key.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    if (key.getPublicKey().toString('base64url') !== publicKey) return null;
    return { subject, publicKey, privateKey };
  } catch { return null; }
}

function validSubscription(input) {
  try {
    const { endpoint, keys } = input;
    const url = new URL(endpoint);
    const allowed = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
    if (!allowed.includes(url.hostname) && !url.hostname.endsWith('.notify.windows.com') &&
        !url.hostname.endsWith('.push.apple.com')) return false;
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.hash ||
        url.href !== endpoint || endpoint.length > 2048 || url.pathname.length < 2) return false;
    if (typeof keys.auth !== 'string' || typeof keys.p256dh !== 'string' ||
        !/^[\w-]{22}$/.test(keys.auth) || !/^[\w-]{87}$/.test(keys.p256dh)) return false;
    return Buffer.from(keys.p256dh, 'base64url')[0] === 4;
  } catch { return false; }
}

async function subscribe(req, res) {
  if (!configuration()) return res.status(503).json({ message: 'Browser notifications are not configured.' });
  if (!validSubscription(req.body)) return res.status(400).json({ message: 'Unsupported browser subscription.' });
  const session = await Session.findOne({ _id: req.sessionId, user: req.user._id, isActive: true, expiresAt: { $gt: new Date() } });
  if (!session) return res.status(401).json({ message: 'Sign in again.' });
  const { endpoint, keys: { auth, p256dh } } = req.body;
  await Device.findOneAndUpdate({ session: session._id }, { owner: req.user._id, endpoint, keys: { auth, p256dh }, expiresAt: session.expiresAt },
    { upsert: true, runValidators: true });
  res.json({ success: true });
}

async function deliver(owner, options = configuration(), send = push.sendNotification.bind(push)) {
  if (!options) return;
  const devices = await Device.find({ owner, expiresAt: { $gt: new Date() } }).lean();
  if (!devices.length) return;
  const sessions = await Session.distinct('_id', {
    _id: { $in: devices.map(item => item.session) }, user: owner, isActive: true, expiresAt: { $gt: new Date() },
  });
  const active = new Set(sessions.map(String));
  for (const device of devices) {
    const filter = { _id: device._id, endpoint: device.endpoint };
    if (!active.has(String(device.session)) || !validSubscription(device)) {
      await Device.deleteOne(filter);
      continue;
    }
    try {
      await send({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify({ kind: 'activity' }),
        { vapidDetails: options, TTL: 120, timeout: 6000 });
    } catch (error) {
      if ([404, 410].includes(error.statusCode)) await Device.deleteOne(filter);
      else console.warn('Browser notification delivery failed');
    }
  }
}

module.exports = { Device, validSubscription, configuration, subscribe, deliver };