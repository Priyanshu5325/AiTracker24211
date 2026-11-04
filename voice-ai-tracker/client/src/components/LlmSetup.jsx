import { useState } from 'react';

const OPTIONS = [
  { id: 'gemini', label: 'Gemini (free tier)', link: 'https://aistudio.google.com/apikey' },
  { id: 'anthropic', label: 'Claude', link: 'https://console.anthropic.com' },
  { id: 'openai', label: 'OpenAI', link: 'https://platform.openai.com/api-keys' },
];

export default function LlmSetup({ llm, onConnect, onDisconnect }) {
  const [provider, setProvider] = useState('gemini');
  const [key, setKey] = useState('');
  const [model, setModel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!llm) return null;

  if (llm.connected) {
    return (
      <div className="llm ok">
        <span>
          Connected to <b>{llm.label}</b>, {llm.model}. Hindi, Hinglish, number words and questions all work.
          {llm.warning && <span className="err" role="status"> {llm.warning}</span>}
        </span>
        {llm.source === 'ui' && <button className="btn ghost small" onClick={onDisconnect}>Disconnect</button>}
      </div>
    );
  }

  const link = OPTIONS.find((o) => o.id === provider)?.link;
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await onConnect(provider, key, model);
      setKey('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="llm warn" onSubmit={submit}>
      <strong>Turn on the AI brain</strong>
      <p>
        Right now only a basic phrase matcher is running. Connect an LLM so the app understands Hindi and Hinglish,
        spoken numbers ("do sau pachaas"), messy sentences and questions like "how much did I spend this week?".
        Your key is tested, then held in the server's memory only.
      </p>
      <div className="row">
        <select value={provider} onChange={(e) => setProvider(e.target.value)} aria-label="AI provider">
          {OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="Paste API key" autoComplete="off" aria-label="API key" />
        <button className="btn" type="submit" disabled={busy || key.trim().length < 8}>{busy ? 'Testing…' : 'Connect'}</button>
      </div>
      <input type="text" className="model-input" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Model (optional, leave empty to auto-pick)" aria-label="Model name" />
      <small>No key yet? <a href={link} target="_blank" rel="noreferrer">Get one here</a>. Or set it in <code>server/.env</code>.</small>
      {error && <div className="err" role="alert">{error}</div>}
    </form>
  );
}
