import { formatDate } from '../utils/format.js';

export default function ReminderList({ reminders, onToggle, onDelete }) {
  const open = reminders.filter((r) => !r.done).length;
  return (
    <section className="card" aria-label="Reminders">
      <div className="card-head"><h2>Reminders</h2><span className="hint">{open} open</span></div>
      <ul className="rem">
        {reminders.length === 0 && <li className="empty-note">No reminders yet. Say: "Remind me to submit the form on Friday."</li>}
        {reminders.map((r) => (
          <li key={r.id} className={r.done ? 'd' : ''}>
            <input type="checkbox" checked={r.done} onChange={(e) => onToggle(r.id, e.target.checked)} aria-label={`Mark "${r.task}" done`} />
            <div className="t">{r.task}<small>{r.due ? formatDate(r.due) : 'No date'}</small></div>
            {r.emailed && !r.emailSkipped && <span className="mailed" title="An email was sent for this reminder">Emailed</span>}
            <button className="x" onClick={() => onDelete(r.id)} aria-label={`Delete ${r.task}`}>×</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
