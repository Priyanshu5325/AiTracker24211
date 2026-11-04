// Timezone helpers for the scheduler and the email templates. Everything is computed
// in the USER's timezone (an IANA name such as "Asia/Kolkata"), not the server's.
const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const cache = new Map();

export function isValidTimeZone(tz) {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return typeof tz === 'string' && tz.length > 0; } catch { return false; }
}

function formatter(timeZone) {
  if (!cache.has(timeZone)) {
    cache.set(timeZone, new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'short',
    }));
  }
  return cache.get(timeZone);
}

// -> { key: '2026-11-08', hour: 20, weekday: 0 (Sunday) }
export function localParts(date, timeZone) {
  const o = {};
  for (const p of formatter(timeZone).formatToParts(new Date(date))) o[p.type] = p.value;
  return { key: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour) % 24, weekday: WEEK.indexOf(o.weekday) };
}

export function addDays(key, n) {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const fmtDay = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

export const fmtShortDay = (key) =>
  new Date(`${key}T12:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const fmtWhen = (iso, timeZone) =>
  new Date(iso).toLocaleString('en-IN', { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const inr = (n) => '₹' + Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 });
