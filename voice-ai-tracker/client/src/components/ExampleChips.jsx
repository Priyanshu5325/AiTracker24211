const EXAMPLES = [
  'Spent 250 rupees on lunch and remind me to submit the form on Friday',
  'Paid 40 rupees for auto',
  'Remind me to call mom tomorrow at 6 pm',
  'Spent 120 on notebook and 60 on chai',
];

export default function ExampleChips({ onPick, disabled }) {
  return (
    <div className="chips">
      <span className="chips-label">Or tap an example</span>
      {EXAMPLES.map((t) => (
        <button key={t} type="button" className="chip" disabled={disabled} onClick={() => onPick(t)}>{t}</button>
      ))}
    </div>
  );
}
