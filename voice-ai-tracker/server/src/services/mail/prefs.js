import { db } from '../../db.js';
import { config } from '../../config.js';
import { HttpError } from '../../middleware/error.js';
import { isValidTimeZone } from './time.js';

const DEFAULTS = {
  email: '',
  remindersEnabled: true,
  weeklyEnabled: true,
  weeklyDay: 0,      // 0 = Sunday
  weeklyHour: 20,    // 8 pm in the user's timezone
  timeZone: 'Asia/Kolkata',
  lastWeeklySent: null, // local date (YYYY-MM-DD) of the last automatic summary
};

export async function getPrefs() {
  const saved = await db.getSetting('mail', {});
  return { ...DEFAULTS, email: config.mail.to, ...saved };
}

// Validates what the browser sends. lastWeeklySent can never be set from outside.
export async function savePrefs(input = {}) {
  const patch = {};
  if ('email' in input) {
    const email = String(input.email ?? '').trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    patch.email = email.slice(0, 200);
  }
  for (const k of ['remindersEnabled', 'weeklyEnabled']) {
    if (k in input) patch[k] = Boolean(input[k]);
  }
  if ('weeklyDay' in input) {
    const d = Number(input.weeklyDay);
    if (!Number.isInteger(d) || d < 0 || d > 6) throw new HttpError(400, 'weeklyDay must be 0 (Sunday) to 6 (Saturday).');
    patch.weeklyDay = d;
  }
  if ('weeklyHour' in input) {
    const h = Number(input.weeklyHour);
    if (!Number.isInteger(h) || h < 0 || h > 23) throw new HttpError(400, 'weeklyHour must be 0 to 23.');
    patch.weeklyHour = h;
  }
  if ('timeZone' in input) {
    if (!isValidTimeZone(input.timeZone)) throw new HttpError(400, 'Unknown timezone.');
    patch.timeZone = input.timeZone;
  }
  // Moving the schedule means "start fresh": allow this week's summary to go out again if it is still ahead.
  if ('weeklyDay' in patch || 'weeklyHour' in patch || 'timeZone' in patch) patch.lastWeeklySent = null;
  const saved = await db.getSetting('mail', {});
  await db.setSetting('mail', { ...saved, ...patch });
  return getPrefs();
}

export async function markWeeklySent(dateKey) {
  const saved = await db.getSetting('mail', {});
  await db.setSetting('mail', { ...saved, lastWeeklySent: dateKey });
}
