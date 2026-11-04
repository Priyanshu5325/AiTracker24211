const STEPS = [['I', 'Voice in'], ['II', 'Understand'], ['III', 'Action'], ['IV', 'Voice out']];

// step: 0 = idle, 1..4 = active step, 5 = all done
export default function PipelineSteps({ step }) {
  return (
    <ol className="steps" aria-label="Progress">
      {STEPS.map(([numeral, label], i) => {
        const state = i + 1 < step ? 'done' : i + 1 === step ? 'act' : '';
        return (
          <li key={label} className={state} aria-current={state === 'act' ? 'step' : undefined}>
            <span className="num" aria-hidden="true">{numeral}</span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
