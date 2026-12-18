import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeLink, customerEvents, targetProgress, hindiTemplate } from '../src/utils/salesActions.mjs';

test('only valid recipients can open a draft, with encoded message text', () => {
  const text = hindiTemplate({ name: 'A & B', status: 'qualified' });
  const wa = new URL(composeLink('WhatsApp', '+91 98765-43210', text));
  assert.equal(wa.pathname, '/919876543210');
  assert.equal(wa.searchParams.get('text'), text);
  const mail = new URL(composeLink('Email', 'test+crm@example.org', 'Hello &bcc=x'));
  assert.equal(mail.searchParams.get('body'), 'Hello &bcc=x');
  assert.equal(mail.searchParams.has('bcc'), false);
  assert.equal(composeLink('WhatsApp', '9876543210', text), null);
  assert.equal(composeLink('Email', 'a@example.org?cc=x', text), null);
  assert.equal(composeLink('Email', 'a@example.org', ' '), null);
});

test('timeline sorts by date, filters and excludes deleted deals', () => {
  const notes = [{ content: 'Proposal sent', createdAt: '2026-10-04' }];
  const deals = [{ name: 'Upgrade', updatedAt: '2026-11-01' }, { isDeleted: true, name: 'Old' }];
  assert.deepEqual(customerEvents(notes, deals).map(item => item.text), ['Upgrade', 'Proposal sent']);
  assert.equal(customerEvents(notes, deals, 'PROPOSAL', 'Note').length, 1);
  assert.equal(customerEvents(notes, deals, 'PROPOSAL', 'Deal').length, 0);
});

test('forecast coverage handles missing, exceeded and unmet targets', () => {
  assert.equal(targetProgress(12, 0), null);
  assert.deepEqual(targetProgress(12, '10'), { percent: 120, gap: 0 });
  assert.deepEqual(targetProgress(25, '100'), { percent: 25, gap: 75 });
});
