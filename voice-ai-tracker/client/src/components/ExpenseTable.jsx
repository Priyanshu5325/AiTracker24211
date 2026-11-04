import { api } from '../api/client.js';
import { formatDate, inr } from '../utils/format.js';
import StatsBar from './StatsBar.jsx';

export default function ExpenseTable({ expenses, onDelete, onClear }) {
  return (
    <section className="card" aria-label="Expenses">
      <div className="card-head"><h2>Expenses</h2><span className="hint">{expenses.length} {expenses.length === 1 ? 'entry' : 'entries'}</span></div>
      <StatsBar expenses={expenses} />
      <div className="scroll">
        <table>
          <thead>
            <tr><th>Date</th><th>What</th><th>Category</th><th className="r">Amount</th><th><span className="sr">Delete</span></th></tr>
          </thead>
          <tbody>
            {expenses.length === 0 && (
              <tr><td colSpan="5" className="empty-note">No expenses yet. Tap the microphone and say: "Spent 250 rupees on lunch."</td></tr>
            )}
            {expenses.map((e) => (
              <tr key={e.id}>
                <td>{formatDate(e.createdAt, false)}</td>
                <td>{e.note}</td>
                <td><span className="cat">{e.category}</span></td>
                <td className="amt">{inr(e.amount)}</td>
                <td><button className="x" onClick={() => onDelete(e.id)} aria-label={`Delete ${e.note}`}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="toolbar">
        <a className="btn ghost small" href={api.csvUrl} download>Download CSV</a>
        <button className="btn ghost small" onClick={onClear}>Clear all</button>
      </div>
    </section>
  );
}
