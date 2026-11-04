// A compact picture of the user's data, handed to the LLM so it can answer
// questions like "how much did I spend this week?" without inventing numbers.
const localDay = (iso, tzOffset) => new Date(new Date(iso).getTime() - tzOffset * 60000).toISOString().slice(0, 10);

export function buildSnapshot(expenses, reminders, { now, tzOffset = 0 }) {
  const today = localDay(now, tzOffset);
  const monthKey = today.slice(0, 7);
  const weekStart = localDay(new Date(new Date(now).getTime() - 6 * 86400000).toISOString(), tzOffset);
  const sum = (rows) => rows.reduce((a, e) => a + e.amount, 0);
  const day = (e) => localDay(e.createdAt, tzOffset);

  const month = expenses.filter((e) => day(e).startsWith(monthKey));
  const byCategoryThisMonth = {};
  for (const e of month) byCategoryThisMonth[e.category] = (byCategoryThisMonth[e.category] || 0) + e.amount;

  return {
    today,
    spentToday: sum(expenses.filter((e) => day(e) === today)),
    spentLast7Days: sum(expenses.filter((e) => day(e) >= weekStart)),
    spentThisMonth: sum(month),
    spentAllTime: sum(expenses),
    byCategoryThisMonth,
    recentExpenses: [...expenses].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 5)
      .map((e) => ({ amount: e.amount, category: e.category, note: e.note, date: day(e) })),
    openReminders: reminders.filter((r) => !r.done).slice(0, 10).map((r) => ({ task: r.task, due: r.due })),
  };
}
