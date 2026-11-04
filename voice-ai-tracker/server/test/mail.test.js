import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.DATA_FILE = path.join(os.tmpdir(), `vat-mail-test-${Date.now()}.json`);
process.env.MAIL_TO = '';

const { config } = await import('../src/config.js');
const { db } = await import('../src/db.js');
const { buildWeeklySummary } = await import('../src/services/mail/summary.js');
const { renderWeeklyEmail } = await import('../src/services/mail/templates.js');
const { runMailTick, _resetSchedulerForTests } = await import('../src/services/mail/scheduler.js');
const { savePrefs } = await import('../src/services/mail/prefs.js');

// Sunday 8 Nov 2026, 20:30 in IST (15:00 UTC)
const NOW = new Date('2026-11-08T15:00:00.000Z');
const TZ = 'Asia/Kolkata';

before(async () => {
  config.mail.dryRun = true; // "ready" without real SMTP; the tests inject their own sender
  await db.insert('expenses', { amount: 250, note: 'Lunch', category: 'Food', createdAt: '2026-11-07T06:00:00.000Z' });
  await db.insert('expenses', { amount: 100, note: 'Auto', category: 'Transport', createdAt: '2026-11-03T06:00:00.000Z' });
  await db.insert('expenses', { amount: 500, note: 'Old trip', category: 'Transport', createdAt: '2026-10-28T06:00:00.000Z' }); // previous week
  await db.insert('expenses', { amount: 999, note: 'Ancient', category: 'Other', createdAt: '2026-09-01T06:00:00.000Z' }); // outside both
  await db.insert('reminders', { task: 'Submit the form', due: '2026-11-08T14:00:00.000Z', done: false, notified: false });
  await db.insert('reminders', { task: 'Future thing', due: '2026-11-10T04:00:00.000Z', done: false, notified: false });
  await db.insert('reminders', { task: 'Missed long ago', due: '2026-11-05T04:00:00.000Z', done: false, notified: false });
});

test('weekly summary: totals, comparison, categories', async () => {
  const s = buildWeeklySummary(await db.all('expenses'), await db.all('reminders'), { now: NOW, timeZone: TZ });
  assert.equal(s.total, 350);
  assert.equal(s.count, 2);
  assert.equal(s.prevTotal, 500);
  assert.equal(s.deltaPct, -30);
  assert.deepEqual(s.byCategory.map((c) => c.name), ['Food', 'Transport']);
  assert.equal(s.perDay.length, 7);
  assert.equal(s.upcoming.length, 1);
  assert.equal(s.upcoming[0].task, 'Future thing');
});

test('weekly email renders html and text', async () => {
  const s = buildWeeklySummary(await db.all('expenses'), await db.all('reminders'), { now: NOW, timeZone: TZ });
  const mail = renderWeeklyEmail(s);
  assert.match(mail.subject, /₹350/);
  assert.match(mail.html, /Day by day/);
  assert.match(mail.html, /Lunch/);
  assert.match(mail.text, /Food: ₹250/);
});

test('empty week does not break the template', () => {
  const s = buildWeeklySummary([], [], { now: NOW, timeZone: TZ });
  const mail = renderWeeklyEmail(s);
  assert.match(mail.html, /No expenses were logged/);
  assert.equal(s.deltaPct, null);
});

test('scheduler: nothing is sent until an email address is saved', async () => {
  const sent = [];
  const r = await runMailTick({ now: NOW, send: async (m) => sent.push(m) });
  assert.equal(sent.length, 0);
  assert.equal(r.weekly, false);
});

test('scheduler: sends due reminder and weekly summary once, skips stale reminder', async () => {
  await savePrefs({ email: 'me@example.com', weeklyDay: 0, weeklyHour: 20, timeZone: TZ });
  const sent = [];
  const send = async (m) => { sent.push(m); return {}; };

  const first = await runMailTick({ now: NOW, send });
  assert.equal(first.reminders, 1);
  assert.equal(first.weekly, true);
  assert.equal(sent.length, 2);
  assert.ok(sent.some((m) => m.subject === 'Reminder: Submit the form'));
  assert.ok(sent.some((m) => /Your week in spending/.test(m.subject)));
  assert.ok(sent.every((m) => m.to === 'me@example.com'));

  // Running again must not send duplicates.
  const second = await runMailTick({ now: new Date(+NOW + 60000), send });
  assert.equal(second.reminders, 0);
  assert.equal(second.weekly, false);
  assert.equal(sent.length, 2);

  const rems = await db.all('reminders');
  assert.equal(rems.find((r) => r.task === 'Missed long ago').emailSkipped, true);
  assert.equal(rems.find((r) => r.task === 'Future thing').emailed, undefined);
});

test('scheduler: a failed send is retried later, not every tick', async () => {
  _resetSchedulerForTests();
  await db.insert('reminders', { task: 'Flaky', due: '2026-11-09T05:00:00.000Z', done: false, notified: false });
  const now = new Date('2026-11-09T05:01:00.000Z');
  let calls = 0;
  const failing = async () => { calls++; throw new Error('smtp down'); };
  const r1 = await runMailTick({ now, send: failing });
  assert.deepEqual(r1.errors, ['smtp down']);
  await runMailTick({ now: new Date(+now + 30000), send: failing }); // inside the 5 minute back-off
  assert.equal(calls, 1);
  const ok = await runMailTick({ now: new Date(+now + 6 * 60000), send: async () => ({}) });
  assert.equal(ok.reminders, 1);
});

test('prefs validation', async () => {
  await assert.rejects(() => savePrefs({ email: 'not-an-email' }), /valid email/);
  await assert.rejects(() => savePrefs({ weeklyDay: 9 }), /weeklyDay/);
  await assert.rejects(() => savePrefs({ timeZone: 'Mars/Base' }), /timezone/);
});
