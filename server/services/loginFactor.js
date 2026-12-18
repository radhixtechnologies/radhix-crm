const crypto = require('node:crypto');
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const AppError = require('../utils/AppError');
const User = require('../models/User');

// Keep enrollment material out of the profile model and its update endpoints.
const factorSchema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  enabled: { type: Boolean, default: false },
  encrypted: { type: Buffer, required: true },
  expiresAt: Date,
  lastStep: Number,
  recovery: [String],
});
factorSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const Factor = mongoose.model('LoginFactor', factorSchema);

function encryptionKey() {
  if (!/^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || '')) {
    throw new AppError('Authenticator setup requires a configured MFA_ENCRYPTION_KEY.', 503);
  }
  return Buffer.from(process.env.MFA_ENCRYPTION_KEY, 'hex');
}

function encrypt(secret, id) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(String(id)));
  const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function decrypt(record) {
  const data = record.encrypted;
  const cipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), data.subarray(0, 12));
  cipher.setAAD(Buffer.from(String(record._id)));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]);
}

function base32(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, pending = 0, result = '';
  for (const byte of bytes) {
    pending = (pending << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      result += alphabet[(pending >>> bits) & 31];
    }
  }
  if (bits) result += alphabet[(pending << (5 - bits)) & 31];
  return result;
}

function totp(secret, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const digest = crypto.createHmac('sha1', secret).update(counter).digest();
  const offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}

function matchStep(record, code) {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code)) return null;
  const secret = decrypt(record);
  const current = Math.floor(Date.now() / 30000);
  for (const step of [current, current - 1, current + 1]) {
    if (crypto.timingSafeEqual(Buffer.from(code), Buffer.from(totp(secret, step)))) return step;
  }
  return null;
}

const hashCode = code => crypto.createHash('sha256').update(code).digest('hex');
const normalize = value => typeof value === 'string' ? value.trim().replace(/[ -]/g, '').toLowerCase() : '';

async function verifyPassword(id, password) {
  const user = await User.findById(id).select('+password');
  if (!user?.isActive || typeof password !== 'string' || !await user.matchPassword(password)) {
    throw new AppError('Current password is incorrect.', 400);
  }
  return user;
}

async function setup(id, password) {
  const user = await verifyPassword(id, password);
  const secret = crypto.randomBytes(20);
  const encrypted = encrypt(secret, id);
  const expiresAt = new Date(Date.now() + 600000);
  try {
    await Factor.findOneAndUpdate({ _id: id, enabled: false }, {
      $set: { encrypted, expiresAt, enabled: false },
    }, { upsert: true });
  } catch (err) {
    if (err.code === 11000) throw new AppError('Two-step sign-in is already enabled.', 409);
    throw err;
  }
  const key = base32(secret);
  const uri = 'otpauth://totp/Radhix:' + encodeURIComponent(user.email) + '?secret=' + key + '&issuer=Radhix';
  return { qr: await QRCode.toDataURL(uri, { width: 240 }), key, expiresAt };
}

async function confirm(id, password, code) {
  await verifyPassword(id, password);
  const pending = await Factor.findOne({ _id: id, enabled: false, expiresAt: { $gt: new Date() } });
  if (!pending) throw new AppError('Setup expired. Start again.', 400);
  const step = matchStep(pending, normalize(code));
  if (step === null) throw new AppError('Check the authenticator code and try again.', 400);
  const codes = Array.from({ length: 8 }, () => crypto.randomBytes(10).toString('hex'));
  const result = await Factor.updateOne({
    _id: id, enabled: false, encrypted: pending.encrypted, expiresAt: { $gt: new Date() },
  }, {
    $set: { enabled: true, lastStep: step, recovery: codes.map(hashCode) },
    $unset: { expiresAt: 1 },
  });
  if (!result.modifiedCount) throw new AppError('Setup changed. Start again.', 409);
  return { codes };
}

async function consume(record, input) {
  const code = normalize(input);
  const filter = { _id: record._id, enabled: true, encrypted: record.encrypted };
  if (/^[a-f0-9]{20}$/.test(code)) {
    const digest = hashCode(code);
    const result = await Factor.updateOne({ ...filter, recovery: digest }, { $pull: { recovery: digest } });
    return result.modifiedCount === 1;
  }
  const step = matchStep(record, code);
  if (step === null) return false;
  const result = await Factor.updateOne({ ...filter, lastStep: { $lt: step } }, { $set: { lastStep: step } });
  return result.modifiedCount === 1;
}

async function loginAllowed(id, code) {
  const record = await Factor.findOne({ _id: id, enabled: true });
  return !record || consume(record, code);
}

async function disable(id, password, code) {
  await verifyPassword(id, password);
  const record = await Factor.findOne({ _id: id, enabled: true });
  if (!record || !await consume(record, code)) throw new AppError('Enter an unused verification code.', 400);
  await Factor.deleteOne({ _id: id, encrypted: record.encrypted });
  return { enabled: false };
}

async function status(id) {
  const record = await Factor.findOne({ _id: id, enabled: true }).select('recovery');
  return { enabled: !!record, remaining: record?.recovery.length || 0 };
}

module.exports = { setup, confirm, loginAllowed, disable, status, totp, base32 };
