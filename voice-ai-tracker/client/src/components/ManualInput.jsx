import { useState } from 'react';

export default function ManualInput({ onSubmit, busy }) {
  const [value, setValue] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!value.trim() || busy) return;
    onSubmit(value);
    setValue('');
  };
  return (
    <form className="row" onSubmit={submit}>
      <label className="sr" htmlFor="typed">Type instead of speaking</label>
      <input id="typed" type="text" value={value} onChange={(e) => setValue(e.target.value)} placeholder="No microphone? Type it here" />
      <button className="btn" type="submit" disabled={busy || !value.trim()}>Send</button>
    </form>
  );
}
