const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { Device, validSubscription, configuration, deliver, subscribe } = require('../services/browserPush');
const Session = require('../models/Session');
const Notification = require('../models/Notification');
const controller = require('../controllers/notificationController');

const keys = require('web-push').generateVAPIDKeys();
const env = { PUSH_PUBLIC_KEY: keys.publicKey, PUSH_PRIVATE_KEY: keys.privateKey, PUSH_SUBJECT: 'mailto:test@example.invalid' };
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/' + crypto.randomUUID(),
  keys: { auth: crypto.randomBytes(16).toString('base64url'), p256dh: keys.publicKey },
};

test('browser notifications validate destinations and paired signing keys', () => {
  assert.ok(configuration(env));
  assert.equal(configuration({ ...env, PUSH_PUBLIC_KEY: 'invalid' }), null);
  assert.equal(validSubscription(subscription), true);
  for (const endpoint of ['http://fcm.googleapis.com/test','https://invalid.example/test','https://localhost/test']) {
    assert.equal(validSubscription({ ...subscription, endpoint }), false);
  }
});

const uri = process.env.MONGODB_URI || '';
test('push delivery respects session state and expires obsolete subscriptions', {
  skip: !/^mongodb:\/\/127\.0\.0\.1:27017\/crm_test_[a-f0-9]+$/.test(uri),
}, async t => {
  await mongoose.connect(uri);
  const owner = new mongoose.Types.ObjectId();
  const other = new mongoose.Types.ObjectId();
  t.after(async () => {
    await Device.deleteMany({ owner });
    await Session.deleteMany({ user: owner });
    await Notification.deleteMany({ user: { $in: [owner, other] } });
    await mongoose.disconnect();
  });
  const expiresAt = new Date(Date.now() + 3600000);
  const session = await Session.create({ user: owner, token: crypto.randomUUID(), expiresAt });
  const user = { _id: owner };
  const res = { set() {}, json(body) { this.body = body; } };
  delete process.env.PUSH_PUBLIC_KEY;
  await Notification.insertMany([{ user: owner, title: 'Salary', message: 'Private' },
    { user: owner, title: 'Read', message: 'Private', isRead: true },
    { user: other, title: 'Other', message: 'Other' }]);
  await controller.getNotifications({ user, query: { unread: 'true' } }, res);
  assert.equal(res.body.total, 2);
  assert.equal(res.body.data.length, 1);
  assert.equal(res.body.unreadCount, 1);
  const ids = (await Notification.find({ user: { $in: [owner, other] }, isRead: false })).map(row => row.id);
  res.status = code => { res.code = code; return res; };
  const request = { user, sessionId: session._id, body: { ids, session: other.toString() } };
  await controller.syncReads(request, res);
  assert.equal(res.code, 403);
  assert.equal(await Notification.countDocuments({ user: owner, isRead: false }), 1);
  request.body.session = session.id;
  await controller.syncReads(request, res);
  assert.equal(await Notification.countDocuments({ user: owner, isRead: false }), 0);
  assert.equal(await Notification.countDocuments({ user: other, isRead: false }), 1);
  Object.assign(process.env, env);
  await subscribe({ sessionId: session._id, user, body: subscription }, res);
  assert.equal(res.body.success, true);
  const sent = [];
  const send = async (_, payload) => sent.push(payload);
  await deliver(other, configuration(env), send);
  await deliver(owner, configuration(env), send);
  assert.deepEqual(sent, ['{"kind":"activity"}']);
  await Session.updateOne({ _id: session._id }, { isActive: false });
  await deliver(owner, configuration(env), send);
  assert.equal(sent.length, 1);
  assert.equal(await Device.countDocuments({ owner }), 0);
});
