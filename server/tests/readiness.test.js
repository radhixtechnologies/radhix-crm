const test = require('node:test');
const assert = require('node:assert/strict');
const { createReadiness } = require('../utils/readiness');

const request = async handler => {
  const res = {
    set(name, value) { this[name] = value; },
    status(code) { this.code = code; return this; },
    json(body) { this.body = body; },
  };
  await handler(null, res);
  assert.equal(res['Cache-Control'], 'no-store');
  return res;
};

test('readiness shares concurrent probes and recovers after a failed ping', async () => {
  let calls = 0;
  const connection = { readyState: 0, db: { command: async () => {
    calls += 1;
    if (calls === 1) throw new Error('internal connection failure');
    return { ok: 1 };
  } } };
  const handler = createReadiness(connection);
  assert.equal((await request(handler)).code, 503);
  connection.readyState = 1;
  const responses = await Promise.all([request(handler), request(handler)]);
  assert.equal(calls, 1);
  for (const res of responses) {
    assert.equal(res.code, 503);
    assert.deepEqual(res.body, { status: 'unavailable' });
  }
  assert.equal((await request(handler)).code, 200);
});

test('readiness returns promptly if the database stops responding', async () => {
  const handler = createReadiness({ readyState: 1, db: { command: () => new Promise(() => {}) } }, 10);
  assert.equal((await request(handler)).code, 503);
});
