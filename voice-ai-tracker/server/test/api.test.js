import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_FILE = path.join(os.tmpdir(), `vat-test-${Date.now()}.json`);
process.env.ANTHROPIC_API_KEY = ''; process.env.GEMINI_API_KEY = ''; process.env.OPENAI_API_KEY = '';

const { offlineParse } = await import('../src/services/offlineParser.js');
const { createApp } = await import('../src/app.js');

// Wed 4 Nov 2026, 10:00 in IST (UTC+5:30 -> getTimezoneOffset = -330)
const ctx = { now: '2026-11-04T04:30:00.000Z', tzOffset: -330 };

test('parser: example sentence from the brief', () => {
  const p = offlineParse('Spent 250 rupees on lunch and remind me to submit the form on Friday', ctx);
  assert.equal(p.expenses.length, 1);
  assert.equal(p.expenses[0].amount, 250);
  assert.equal(p.expenses[0].category, 'Food');
  assert.equal(p.reminders.length, 1);
  assert.match(p.reminders[0].task, /submit the form/i);
  // Friday 6 Nov 2026, 09:00 IST = 03:30 UTC
  assert.equal(p.reminders[0].due, '2026-11-06T03:30:00.000Z');
});

test('parser: two expenses', () => {
  const p = offlineParse('Spent 120 on notebook and 60 on chai', ctx);
  assert.deepEqual(p.expenses.map((e) => e.amount), [120, 60]);
});

test('parser: reminder with time', () => {
  const p = offlineParse('Remind me to call mom tomorrow at 6 pm', ctx);
  assert.equal(p.reminders[0].due, '2026-11-05T12:30:00.000Z'); // 18:00 IST
});

let server, base;
before(async () => {
  server = createApp().listen(0);
  base = `http://localhost:${server.address().port}/api`;
});
after(() => server.close());

test('API: voice -> expense + reminder are stored', async () => {
  const r = await fetch(`${base}/voice/process`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'Spent 250 rupees on lunch and remind me to submit the form on Friday', ...ctx }),
  });
  const body = await r.json();
  assert.equal(r.status, 200);
  assert.equal(body.acted, true);
  assert.match(body.reply, /Done/);
  const exp = await (await fetch(`${base}/expenses`)).json();
  const rem = await (await fetch(`${base}/reminders`)).json();
  assert.equal(exp.length, 1);
  assert.equal(rem.length, 1);
});

test('API: validation and delete', async () => {
  const bad = await fetch(`${base}/voice/process`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.equal(bad.status, 400);
  const [e] = await (await fetch(`${base}/expenses`)).json();
  const del = await fetch(`${base}/expenses/${e.id}`, { method: 'DELETE' });
  assert.equal(del.status, 204);
});
