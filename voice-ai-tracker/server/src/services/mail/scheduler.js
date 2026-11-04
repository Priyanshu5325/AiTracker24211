// Background job: every MAIL_CHECK_MS it (1) emails reminders that have come due and
// (2) sends the weekly spend summary at the chosen day and hour. It works even when
// the browser tab is closed, because it runs inside the server.
import { db } from '../../db.js';
import { config } from '../../config.js';
import { mailStatus, sendMail } from './mailer.js';
import { getPrefs, markWeeklySent } from './prefs.js';
import { localParts } from './time.js';
import { buildWeeklySummary } from './summary.js';
import { renderReminderEmail, renderWeeklyEmail } from './templates.js';

const GRACE_MS = 24 * 3600e3; // a reminder missed by more than a day is marked skipped, not emailed late
const MAX_ATTEMPTS = 3;
const RETRY_MS = 5 * 60e3;
let running = false;
let weeklyRetryAt = 0;

export async function buildWeekly(prefs, now = new Date()) {
  const [expenses, reminders] = await Promise.all([db.all('expenses'), db.all('reminders')]);
  return renderWeeklyEmail(buildWeeklySummary(expenses, reminders, { now, timeZone: prefs.timeZone }));
}

export async function runMailTick({ now = new Date(), send = sendMail } = {}) {
  const out = { reminders: 0, weekly: false, errors: [] };
  const prefs = await getPrefs();
  if (!prefs.email || !mailStatus().ready) return out;
  const nowMs = +now;

  if (prefs.remindersEnabled) {
    for (const r of await db.all('reminders')) {
      if (r.done || r.emailed || !r.due) continue;
      const due = +new Date(r.due);
      if (due > nowMs) continue;
      if (nowMs - due > GRACE_MS) { await db.update('reminders', r.id, { emailed: true, emailSkipped: true }); continue; }
      if ((r.emailAttempts || 0) >= MAX_ATTEMPTS) continue;
      if (r.emailRetryAt && nowMs < +new Date(r.emailRetryAt)) continue;
      try {
        await send({ to: prefs.email, ...renderReminderEmail(r, prefs) });
        await db.update('reminders', r.id, { emailed: true, emailedAt: new Date(nowMs).toISOString() });
        out.reminders++;
      } catch (err) {
        await db.update('reminders', r.id, { emailAttempts: (r.emailAttempts || 0) + 1, emailRetryAt: new Date(nowMs + RETRY_MS).toISOString() });
        out.errors.push(err.message);
      }
    }
  }

  if (prefs.weeklyEnabled) {
    const p = localParts(nowMs, prefs.timeZone);
    const isTime = p.weekday === prefs.weeklyDay && p.hour >= prefs.weeklyHour && prefs.lastWeeklySent !== p.key;
    if (isTime && nowMs >= weeklyRetryAt) {
      try {
        await send({ to: prefs.email, ...(await buildWeekly(prefs, now)) });
        await markWeeklySent(p.key);
        out.weekly = true;
      } catch (err) {
        weeklyRetryAt = nowMs + 10 * 60e3;
        out.errors.push(err.message);
      }
    }
  }
  return out;
}

export function startMailScheduler() {
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const r = await runMailTick();
      if (r.reminders || r.weekly) console.log(`[mail] sent ${r.reminders} reminder email(s)${r.weekly ? ' and the weekly summary' : ''}`);
      for (const e of r.errors) console.error('[mail] failed:', e);
    } catch (err) {
      console.error('[mail] scheduler error:', err);
    } finally {
      running = false;
    }
  };
  const id = setInterval(tick, config.mail.checkMs);
  id.unref?.();
  return () => clearInterval(id);
}

export function _resetSchedulerForTests() { weeklyRetryAt = 0; }
