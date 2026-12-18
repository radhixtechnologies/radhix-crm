import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

test('push hides private content and opens the internal inbox', async () => {
  const handlers = {};
  let shown, opened, closed, task;
  const waitUntil = promise => { task = promise; };
  runInNewContext(source, { self: {
    addEventListener(name, fn) { handlers[name] = fn; },
    registration: { async showNotification(title, options) { shown = { title, options }; } },
    clients: { async openWindow(url) { opened = url; } },
  } });
  handlers.push({ data: { text: () => 'Private salary' }, waitUntil });
  await task;
  assert.equal(shown.title, 'CRM');
  assert.doesNotMatch(JSON.stringify(shown), /salary/i);
  handlers.notificationclick({ notification: { close() { closed = true; } }, waitUntil });
  await task;
  assert.equal(closed, true);
  assert.equal(opened, '/notifications');
});

function worker(fetch) {
  const listeners = {};
  const cached = [];
  const cache = {
    add: async url => cached.push(url),
    match: async url => cached.includes(url) ? 'offline page' : undefined,
  };
  const origin = 'https://workspace.example';
  runInNewContext(source, {
    URL, fetch, Response,
    self: {
      location: { origin },
      addEventListener: (name, handle) => { listeners[name] = handle; },
    },
    caches: { open: async () => cache },
  });
  return {
    cached,
    async install() {
      let complete;
      listeners.install({ waitUntil: promise => { complete = promise; } });
      await complete;
    },
    async navigate(path, method = 'GET', mode = 'navigate') {
      let result;
      listeners.fetch({
        request: { url: new URL(path, origin).href, method, mode },
        respondWith: promise => { result = promise; },
      });
      return result;
    },
  };
}

test('offline fallback handles navigation without caching CRM records or form data', async () => {
  const app = worker(async () => { throw new Error('offline'); });
  await app.install();
  assert.equal(await app.navigate('/sales/planner'), 'offline page');
  assert.equal(await app.navigate('/api/leads'), undefined);
  assert.equal(await app.navigate('/uploads/document.pdf'), undefined);
  assert.equal(await app.navigate('/sales/leads', 'POST'), undefined);
  assert.equal(await app.navigate('/sales/leads', 'GET', 'cors'), undefined);
  assert.equal(await app.navigate('https://other.example/'), undefined);
  assert.deepEqual(app.cached, ['/offline.html']);
});

test('the worker preserves HTTP responses, including server errors', async () => {
  const app = worker(async () => new Response('unavailable', { status: 503 }));
  await app.install();
  assert.equal((await app.navigate('/dashboard')).status, 503);
  assert.deepEqual(app.cached, ['/offline.html']);
});
