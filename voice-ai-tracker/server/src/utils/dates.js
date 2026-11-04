// Date helpers that respect the USER's timezone, not the server's.
// The client sends its current time and getTimezoneOffset() (minutes, positive = behind UTC).

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function parseWhen(text, nowIso, tzOffset = 0) {
  const s = text.toLowerCase();
  const now = nowIso ? new Date(nowIso) : new Date();
  const local = new Date(now.getTime() - tzOffset * 60000);
  const d = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 9, 0));
  let found = false;

  if (/day after tomorrow|parso/.test(s)) { d.setUTCDate(d.getUTCDate() + 2); found = true; }
  else if (/tomorrow|\bkal\b/.test(s)) { d.setUTCDate(d.getUTCDate() + 1); found = true; }
  else if (/today|tonight|\baaj\b/.test(s)) { found = true; }
  else {
    for (let i = 0; i < 7; i++) {
      if (new RegExp(`\\b${DAYS[i]}\\b`).test(s)) {
        let diff = (i - d.getUTCDay() + 7) % 7;
        if (diff === 0) diff = 7;
        d.setUTCDate(d.getUTCDate() + diff);
        found = true;
        break;
      }
    }
  }

  const tm = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || s.match(/\bat\s*(\d{1,2})(?::(\d{2}))?\b/);
  if (tm) {
    let h = Number(tm[1]);
    const m = Number(tm[2] || 0);
    if (tm[3] === 'pm' && h < 12) h += 12;
    if (tm[3] === 'am' && h === 12) h = 0;
    d.setUTCHours(h, m);
    found = true;
  } else if (/evening|tonight/.test(s)) d.setUTCHours(18, 0);
  else if (/afternoon/.test(s)) d.setUTCHours(15, 0);

  if (!found) return null;
  return new Date(d.getTime() + tzOffset * 60000).toISOString();
}
