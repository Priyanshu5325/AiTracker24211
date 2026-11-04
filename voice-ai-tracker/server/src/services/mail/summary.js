import { addDays, fmtShortDay, localParts } from './time.js';

// The last 7 local days, today included, compared with the 7 days before that.
export function buildWeeklySummary(expenses, reminders, { now = new Date(), timeZone = 'Asia/Kolkata' } = {}) {
  const nowMs = +new Date(now);
  const todayKey = localParts(nowMs, timeZone).key;
  const days = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6));
  const prevDays = new Set(Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 13)));
  const thisWeek = new Set(days);
  const dayOf = (e) => localParts(e.createdAt, timeZone).key;

  const week = [];
  let prevTotal = 0;
  for (const e of expenses) {
    const k = dayOf(e);
    if (thisWeek.has(k)) week.push({ ...e, day: k });
    else if (prevDays.has(k)) prevTotal += e.amount;
  }

  const total = week.reduce((a, e) => a + e.amount, 0);
  const perDay = days.map((key) => ({ key, total: week.filter((e) => e.day === key).reduce((a, e) => a + e.amount, 0) }));
  const cats = {};
  for (const e of week) cats[e.category] = (cats[e.category] || 0) + e.amount;
  const byCategory = Object.entries(cats)
    .map(([name, t]) => ({ name, total: t, share: total ? t / total : 0 }))
    .sort((a, b) => b.total - a.total);
  const topExpenses = [...week].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const busiest = perDay.reduce((best, d) => (d.total > best.total ? d : best), { key: null, total: 0 });

  const open = reminders.filter((r) => !r.done && r.due);
  const overdue = open.filter((r) => +new Date(r.due) < nowMs).sort((a, b) => new Date(a.due) - new Date(b.due));
  const upcoming = open
    .filter((r) => +new Date(r.due) >= nowMs && +new Date(r.due) <= nowMs + 7 * 86400000)
    .sort((a, b) => new Date(a.due) - new Date(b.due));

  return {
    timeZone,
    from: days[0],
    to: days[6],
    rangeLabel: `${fmtShortDay(days[0])} to ${fmtShortDay(days[6])}`,
    total,
    count: week.length,
    avgPerDay: total / 7,
    prevTotal,
    deltaPct: prevTotal > 0 ? Math.round(((total - prevTotal) / prevTotal) * 100) : null,
    perDay,
    busiest: busiest.total > 0 ? busiest : null,
    byCategory,
    topExpenses,
    overdue,
    upcoming,
  };
}
