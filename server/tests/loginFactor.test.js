const test = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const crypto = require('node:crypto');
const User = require('../models/User');
const factor = require('../services/loginFactor');

test('authenticator encoding and standard six-digit time code', () => {
  assert.equal(factor.base32(Buffer.from('foobar')), 'MZXW6YTBOI');
  assert.equal(factor.totp(Buffer.from('12345678901234567890'), 1), '287082');
});

const uri = process.env.MONGODB_URI || '';
test('enrollment, login challenge, replay protection and recovery', {
  skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri),
}, async t => {
  process.env.MFA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  const password = crypto.randomBytes(18).toString('hex');
  await mongoose.connect(uri);
  const id = new mongoose.Types.ObjectId();
  const Factor = mongoose.model('LoginFactor');
  t.after(async () => {
    await Factor.deleteOne({ _id: id });
    await User.deleteOne({ _id: id });
    await mongoose.disconnect();
  });
  const user = await User.create({ _id: id, name: 'Test', email: id + '@example.invalid', password });
  assert.equal(await factor.loginAllowed(id), true);
  await assert.rejects(factor.setup(id, ''), /password/);
  const setup = await factor.setup(id, password);
  assert.match(setup.qr, /^data:image\/png/);
  assert.equal(await factor.loginAllowed(id), true);
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...setup.key].map(c => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('');
  const secret = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const step = Math.floor(Date.now() / 30000);
  const confirmed = await factor.confirm(id, password, factor.totp(secret, step));
  assert.equal(confirmed.codes.length, 8);
  assert.equal(await factor.loginAllowed(id), false);
  const auth = require('../services/authService');
  const challenge = await auth.login(user.email, password);
  assert.equal(challenge.requiresTwoFactor, true);
  assert.equal(challenge.token, undefined);
  assert.equal(await factor.loginAllowed(id, factor.totp(secret, step)), false);
  const results = await Promise.all([1, 2].map(() => factor.loginAllowed(id, factor.totp(secret, step + 1))));
  assert.equal(results.filter(Boolean).length, 1);
  assert.equal(await factor.loginAllowed(id, confirmed.codes[0]), true);
  assert.equal(await factor.loginAllowed(id, confirmed.codes[0]), false);
  assert.equal((await factor.status(id)).remaining, 7);
  await assert.rejects(factor.setup(id, password), /already enabled/);
  await factor.disable(id, password, confirmed.codes[1]);
  assert.equal((await factor.status(id)).enabled, false);
  const Session = require('../models/Session');
  const { protect, optionalAuth } = require('../middlewares/auth');
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  const token = require('../utils/generateToken');
  const start = () => Session.create({ user: id, token: token(id), expiresAt: new Date(Date.now() + 3600000) });
  const check = async (session, middleware = protect) => {
    const req = { headers: { authorization: 'Bearer ' + session.token } };
    const res = { status(code) { this.code = code; return this; }, json() {} };
    await middleware(req, res, () => {});
    return req.sessionId ? 200 : res.code || 0;
  };
  try {
    const first = await start();
    const second = await start();
    assert.notEqual(first.token, second.token);
    assert.equal(await check(first), 200);
    const list = await auth.getUserSessions(id, first.id);
    assert.equal(list.data.filter(row => row.current).length, 1);
    assert.ok(list.data.every(row => !row.token));
    await assert.rejects(auth.revokeSession(new mongoose.Types.ObjectId(), second.id, first.id));
    await auth.revokeSession(id, second.id, first.id);
    assert.equal(await check(second), 401);
    assert.equal(await check(second, optionalAuth), 0);
    assert.equal(await check(first), 200);
    await auth.logout(first.token);
    assert.equal(await check(first), 401);
  } finally { await Session.deleteMany({ user: id }); }
});
