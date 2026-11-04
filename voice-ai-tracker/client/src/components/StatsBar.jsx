import { inr, sameDay } from '../utils/format.js';

export default function StatsBar({ expenses }) {
  const weekStart = new Date();
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - 6); // today plus the 6 days before, same window as the weekly email
  const sum = (rows) => rows.reduce((a, e) => a + e.amount, 0);
  return (
    <div className="stats">
      <div className="stat"><span>Today</span><b>{inr(sum(expenses.filter((e) => sameDay(e.createdAt, new Date()))))}</b></div>
      <div className="stat"><span>Last 7 days</span><b>{inr(sum(expenses.filter((e) => new Date(e.createdAt) >= weekStart)))}</b></div>
      <div className="stat"><span>All time</span><b>{inr(sum(expenses))}</b></div>
    </div>
  );
}
