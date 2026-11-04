import { formatDate, inr } from '../utils/format.js';

// Makes the AI's work visible: what it heard, what it extracted, and how.
export default function UnderstoodPanel({ result }) {
  if (!result) return null;
  const { brain, latencyMs, llmWaitedMs, llmError, understood, language, created } = result;
  const chips = [
    ...created.expenses.map((e) => ({ k: e.id, t: 'Expense', v: `${inr(e.amount)}, ${e.category}, ${e.note}` })),
    ...created.reminders.map((r) => ({ k: r.id, t: 'Reminder', v: `${r.task}, ${r.due ? formatDate(r.due) : 'no date'}` })),
  ];
  return (
    <details className="understood" open={Boolean(llmError)}>
      <summary>
        <b>{brain.mode === 'llm' ? 'What the AI understood' : 'What the basic parser found'}</b>
        <span className="u-meta">
          {brain.mode === 'llm' ? `${brain.label}, ${brain.model}` : 'rule-based'} · {latencyMs} ms{llmWaitedMs ? ` (${llmWaitedMs} ms waiting for the AI)` : ''}{language ? ` · ${language}` : ''}
        </span>
      </summary>
      <div className="u-body">
        {understood && <p className="u-text">{understood}</p>}
        {chips.length > 0 ? (
          <ul className="u-chips">{chips.map((c) => <li key={c.k}><span>{c.t}</span>{c.v}</li>)}</ul>
        ) : (
          <p className="u-text mute">Nothing was saved from this one.</p>
        )}
        {llmError && <div className="err" role="alert">The AI call failed ({llmError}), so the basic parser was used instead.</div>}
      </div>
    </details>
  );
}
