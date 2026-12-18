import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../src/utils/stageQueue.mjs';

const lead = { _id: 'a'.repeat(24), name: 'Private Name', status: 'new', updatedAt: '2026-12-14T00:00:00Z' };
function fixture() {
  const env = { session: 'b'.repeat(24), connected: false, stored: null, attempts: 0, code: null };
  const queue = createQueue({
    session: () => env.session, online: () => env.connected, changed() {},
    storage: { getItem: () => env.stored, setItem: (_, s) => { env.stored = s; }, removeItem: () => { env.stored = null; } },
    async send(row, owner) {
      env.attempts++;
      assert.equal(owner, env.session);
      assert.equal(row.version, lead.updatedAt);
      if (env.code) throw Object.assign(new Error(), { response: { status: env.code } });
    },
  });
  queue.init();
  queue.enqueue(lead, 'qualified');
  return { queue, env };
}

test('queued stages persist without customer fields and drain once', async () => {
  const { queue, env } = fixture();
  assert.ok(!env.stored.includes(lead.name));
  assert.throws(() => queue.enqueue(lead, 'lost'));
  queue.init();
  await queue.sync();
  assert.equal(env.attempts, 0);
  env.connected = true;
  await Promise.all([queue.sync(), queue.sync()]);
  assert.equal(env.attempts, 1);
  assert.equal(env.stored, null);
});

test('new sessions cannot replay a previous queue', async () => {
  const { queue, env } = fixture();
  env.session = 'c'.repeat(24);
  env.connected = true;
  await queue.sync();
  assert.equal(env.attempts, 0);
  assert.equal(queue.snapshot().rows.length, 0);
});

test('conflicts wait for manual review while temporary failures can retry', async () => {
  const { queue, env } = fixture();
  env.connected = true;
  env.code = 503;
  await queue.sync();
  assert.equal(queue.snapshot().rows[0].issue, 'retry');
  env.code = 409;
  await queue.sync(true);
  assert.equal(queue.snapshot().rows[0].issue, 'conflict');
  await queue.sync(true);
  assert.equal(env.attempts, 2);
  queue.discard(lead._id);
  assert.equal(env.stored, null);
});