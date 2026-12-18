const { test } = require('node:test');
const assert = require('node:assert/strict');
const { generate, provider } = require('../services/salesAssistant');
const { EventEmitter } = require('node:events');
const metrics = require('../middlewares/requestMetrics');

test('assistant forwards only fixed options to configured service', async () => {
  const env = { CRM_AI_MODEL: 'mock', CRM_AI_ENDPOINT: 'http://127.0.0.1:1111/chat' };
  const input = { channel: 'WhatsApp', stage: 'new', language: 'Hindi', name: 'Private customer' };
  assert.equal(provider({ ...env, CRM_AI_ENDPOINT: 'http://public.example/chat' }), null);
  await assert.rejects(generate(input, {}), /not configured/);
  await assert.rejects(generate({ ...input, stage: 'custom' }, env), /Invalid/);
  const answer = await generate(input, env, async (url, options) => {
    assert.equal(url.hostname, '127.0.0.1');
    assert.equal(options.redirect, 'error');
    assert.doesNotMatch(options.body, /Private customer/);
    assert.match(options.body, /WhatsApp.*Hindi/);
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Test draft' } }] }) };
  });
  assert.equal(answer, 'Test draft');
});

test('request error logs omit private URLs, headers and request data', t => {
  const log = t.mock.method(console, 'error', () => {});
  const res = Object.assign(new EventEmitter(), { statusCode: 500, setHeader(_, value) { this.id = value; } });
  metrics({ method: 'POST', url: '/private', headers: { authorization: 'private' }, body: 'private' }, res, () => {});
  res.emit('finish');
  const entry = log.mock.calls[0].arguments[0];
  assert.doesNotMatch(entry, /private/);
  assert.equal(JSON.parse(entry).requestId, res.id);
});